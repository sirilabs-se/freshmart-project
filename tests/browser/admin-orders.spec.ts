// The store admin's order list and order page, against the built app.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import { platformPool } from '../db/connections.ts';
import { addOrder, type TestOrder } from '../db/order-data.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';

const password = 'Abcdef1!';

let platform: pg.Pool;
let store: TestStore;
let host: string;

test.beforeAll(() => {
	platform = platformPool();
});
test.afterAll(async () => {
	await platform.end();
});

// A store of its own for each test, so that the counts are known.
test.beforeEach(async ({ page }) => {
	store = await addStore(platform, 'orders');
	host = `${store.slug}.localhost`;
	await platform.query("update tenant_settings set default_locale = 'en' where tenant_id = $1", [
		store.tenantId
	]);
	await platform.query('delete from orders where tenant_id = $1', [store.tenantId]);
	await page.setExtraHTTPHeaders({
		'x-forwarded-proto': 'http',
		'x-forwarded-for': randomUUID()
	});
});

async function addPerson(role: 'customer' | 'staff', firstName: string) {
	const email = `${randomUUID()}@example.com`;
	const { rows } = await platform.query<{ id: string }>(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role, first_name, last_name)
		values ($1, $2, $3, now(), $4, $5, 'Berg') returning id`,
		[store.tenantId, email, await hashPassword(password), role, firstName]
	);
	return { id: rows[0].id, email };
}

const ready = (page: Page) => page.waitForLoadState('networkidle');
const heading = (page: Page, name: string | RegExp) =>
	page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string | RegExp) =>
	page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) =>
	page.getByRole('tab', { name: new RegExp(`^${name} \\d`) });
const history = (page: Page) => page.getByRole('region', { name: 'History' }).getByRole('listitem');

async function signIn(page: Page, email: string) {
	await page.goto(at(host, '/login'));
	await ready(page);
	await page.getByRole('textbox', { name: 'Email address' }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(host, '/'));
}

async function signInStaff(page: Page, firstName = 'Anna') {
	const staff = await addPerson('staff', firstName);
	await signIn(page, staff.email);
	return staff;
}

/** An order with the event "placed", as the checkout makes it. */
async function placed(order: TestOrder = {}) {
	const added = await addOrder(platform, store, {
		items: [{ productId: store.productId, name: 'Oat milk', quantity: 2 }],
		...order
	});
	await platform.query(
		`insert into order_events (tenant_id, order_id, type, actor_account_id, created_at)
		values ($1, $2, 'placed', $3, now() - interval '1 minute')`,
		[store.tenantId, added.id, order.accountId ?? null]
	);
	return added;
}

const statusOf = async (id: string) =>
	(await platform.query<{ status: string }>('select status from orders where id = $1', [id]))
		.rows[0].status;
const eventCount = async (id: string) =>
	(await platform.query('select 1 from order_events where order_id = $1', [id])).rowCount;

test('a new order is packed and sent, and the customer sees it', async ({ page, browser }) => {
	const customer = await addPerson('customer', 'Carl');
	const order = await placed({ accountId: customer.id });
	await signInStaff(page);
	await page.goto(at(host, '/admin/orders'));
	await ready(page);
	await expect(tab(page, 'New')).toHaveAttribute('aria-selected', 'true');
	await page.getByRole('link', { name: order.number }).click();
	await expect(heading(page, `Order ${order.number}`)).toBeVisible();

	await button(page, 'Mark as packed').click();
	await expect(page.getByRole('status').filter({ hasText: 'is packed' }).first()).toBeAttached();
	await button(page, 'Send out').click();
	await expect(page.getByRole('link', { name: 'Deliver and take payment' })).toBeVisible();
	await expect(history(page)).toContainText([
		'Anna Berg sent it out',
		'Anna Berg marked it as packed',
		'Test Testsson (customer) placed the order'
	]);
	await expect(history(page).first()).toContainText(/today \d\d:\d\d/);

	const theirs = await browser.newPage();
	await theirs.setExtraHTTPHeaders({ 'x-forwarded-for': randomUUID() });
	await signIn(theirs, customer.email);
	await theirs.goto(at(host, `/account/orders/${order.number}`));
	await expect(theirs.getByRole('main')).toContainText('Out for delivery');
	await theirs.close();
});

test('a double click takes one step', async ({ page }) => {
	const order = await placed();
	await signInStaff(page);
	await page.goto(at(host, `/admin/orders/${order.number}`));
	await ready(page);
	await button(page, 'Mark as packed').dblclick();
	await expect(button(page, 'Send out')).toBeVisible();
	await ready(page);
	expect(await statusOf(order.id)).toBe('packed');
	expect(await eventCount(order.id)).toBe(2);
});

test('cancelling asks for a reason, and the customer gets one email', async ({ page }) => {
	const email = `${randomUUID()}@example.com`;
	const order = await placed({ email });
	await signInStaff(page);
	await page.goto(at(host, `/admin/orders/${order.number}`));
	await ready(page);
	await page.getByRole('link', { name: 'Cancel order' }).click();
	const dialog = page.getByRole('dialog', { name: 'Cancel order' });
	await dialog.getByRole('button', { name: 'Cancel order' }).click();
	await expect(dialog).toContainText('Choose a reason');
	await expect(dialog.getByRole('radio').first()).toBeFocused();
	expect(await statusOf(order.id)).toBe('placed');

	// Without a connection the dialog stays, with the choice in it.
	await dialog.getByRole('radio', { name: 'Out of stock' }).check();
	await page.context().setOffline(true);
	await dialog.getByRole('button', { name: 'Cancel order' }).click();
	await expect(dialog).toContainText('Could not save');
	await expect(dialog.getByRole('radio', { name: 'Out of stock' })).toBeChecked();
	await page.context().setOffline(false);

	await dialog.getByRole('button', { name: 'Cancel order' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('main')).toContainText(/Cancelled today \d\d:\d\d: Out of stock/);
	await expect(history(page).first()).toContainText('Anna Berg cancelled it: Out of stock');
	await expect(heading(page, `Order ${order.number}`)).toBeFocused();
	await expect(page.getByRole('link', { name: 'Cancel order' })).toHaveCount(0);
	const sent = await platform.query('select 1 from notifications where recipient = $1', [email]);
	expect(sent.rowCount).toBe(1);
});

test('without a connection a step says so', async ({ page }) => {
	const order = await placed();
	await signInStaff(page);
	await page.goto(at(host, `/admin/orders/${order.number}`));
	await ready(page);
	await page.context().setOffline(true);
	await button(page, 'Mark as packed').click();
	await expect(page.getByRole('alert')).toContainText('Could not save');
	await expect(button(page, 'Close')).toBeFocused();
	await page.context().setOffline(false);
	await button(page, 'Mark as packed').click();
	await expect(button(page, 'Send out')).toBeVisible();
});

test('a step on an order that someone else changed saves nothing', async ({ page }) => {
	const order = await placed();
	await signInStaff(page);
	await page.goto(at(host, `/admin/orders/${order.number}`));
	await ready(page);
	// The customer cancels while the page is open.
	await platform.query("update orders set status = 'cancelled' where id = $1", [order.id]);
	await platform.query(
		`insert into order_events (tenant_id, order_id, type, created_at) values ($1, $2, 'cancelled', now())`,
		[store.tenantId, order.id]
	);
	await button(page, 'Mark as packed').click();
	await expect(page.getByRole('alert')).toContainText(
		'This order was changed by the customer. Reload to continue.'
	);
	const reload = page.getByRole('link', { name: 'Reload' });
	await expect(reload).toBeFocused();
	await reload.click();
	await expect(page.getByRole('main')).toContainText(/The customer cancelled it today/);
	expect(await statusOf(order.id)).toBe('cancelled');
	expect(await eventCount(order.id)).toBe(2);
});

test('a delivered order cannot be changed with a form made by hand', async ({ page }) => {
	const order = await placed({ status: 'delivered' });
	await signInStaff(page);
	const session = (await page.context().cookies()).find(({ name }) => name === 'session')!;
	const { rows } = await platform.query<{ id: string }>(
		'select id from order_events where order_id = $1',
		[order.id]
	);
	for (const [action, body] of [
		['move', `to=packed&seen=${rows[0].id}`],
		['cancel', `reason=other&seen=${rows[0].id}`]
	]) {
		const reply = await request(host, `/admin/orders/${order.number}?/${action}`, {
			method: 'POST',
			headers: {
				cookie: `session=${session.value}`,
				origin: at(host, ''),
				accept: 'text/html',
				'content-type': 'application/x-www-form-urlencoded'
			},
			body
		});
		expect(reply.status).toBe(409);
	}
	expect(await statusOf(order.id)).toBe('delivered');
	expect(await eventCount(order.id)).toBe(1);
});

test('new orders are told about without moving the list', async ({ page }) => {
	const first = await placed();
	await signInStaff(page);
	await page.clock.install();
	await page.goto(at(host, '/admin/orders'));
	await ready(page);
	const second = await placed();
	await page.clock.fastForward(31_000);
	await expect(button(page, '1 new order')).toBeVisible();
	await expect(tab(page, 'New')).toHaveText(/New\s*2/);
	await expect(page.getByRole('link', { name: second.number })).toHaveCount(0);

	// A search in the field, which "new orders" clears.
	await page.getByRole('searchbox').fill('Testsson');
	await page.clock.fastForward(500);
	await expect(page).toHaveURL(at(host, '/admin/orders?q=Testsson'));
	await placed();
	await page.clock.fastForward(31_000);
	await button(page, /new order/).click();
	await expect(page.getByRole('searchbox')).toHaveValue('');
	await expect(page.getByRole('link', { name: second.number })).toBeVisible();
	await expect(page.getByRole('link', { name: first.number })).toBeVisible();
	await expect(tab(page, 'New')).toBeFocused();
	await expect(button(page, /new order/)).toHaveCount(0);
});

test('tabs and search are in the address, and arrows move between tabs', async ({ page }) => {
	const packed = await placed({ status: 'packed' });
	await signInStaff(page);
	await page.goto(at(host, '/admin/orders'));
	await ready(page);
	await expect(page.getByRole('main')).toContainText('No new orders');
	await tab(page, 'New').focus();
	await page.keyboard.press('ArrowRight');
	await expect(page).toHaveURL(at(host, '/admin/orders?tab=packed'));
	await expect(tab(page, 'Packed')).toBeFocused();
	await page.keyboard.press('Home');
	await expect(page).toHaveURL(at(host, '/admin/orders'));

	await page.getByRole('searchbox', { name: 'Search orders' }).fill('070-174 06 05');
	await expect(page.getByRole('main')).toContainText('There are results in other tabs:');
	await expect(page.getByRole('searchbox')).toBeFocused();
	await page.getByRole('link', { name: 'Packed (1)' }).click();
	await expect(page).toHaveURL(/tab=packed&q=/);
	await expect(page.getByRole('link', { name: packed.number })).toBeVisible();
});

test('a search that waits does not take the person back from an order', async ({ page }) => {
	const order = await placed();
	await signInStaff(page);
	await page.goto(at(host, '/admin/orders'));
	await ready(page);
	await page.getByRole('searchbox').fill('Test');
	await page.getByRole('link', { name: order.number }).click();
	await expect(heading(page, `Order ${order.number}`)).toBeVisible();
	// Longer than the search waits.
	await page.waitForTimeout(600);
	await expect(page).toHaveURL(at(host, `/admin/orders/${order.number}`));
});

test('a slow answer keeps what is typed, and Back changes the field', async ({ page }) => {
	await signInStaff(page);
	await page.goto(at(host, '/admin/orders'));
	await ready(page);
	await tab(page, 'Packed').click();
	await expect(page).toHaveURL(at(host, '/admin/orders?tab=packed'));
	const first = Promise.withResolvers<void>();
	const later = Promise.withResolvers<void>();
	let asked = 0;
	await page.route(/__data\.json/, async (route) => {
		await (asked++ ? later : first).promise;
		await route.continue();
	});
	const field = page.getByRole('searchbox');
	await field.pressSequentially('Kund');
	await expect.poll(() => asked).toBe(1);
	await field.pressSequentially(' nummer');
	first.resolve();
	await expect(page).toHaveURL(/q=Kund$/);
	expect(await field.inputValue()).toBe('Kund nummer');
	later.resolve();
	await field.pressSequentially(' tolv');
	await expect(page).toHaveURL(/q=Kund\+nummer\+tolv$/);
	await expect(field).toHaveValue('Kund nummer tolv');

	await page.goBack();
	await expect(page).toHaveURL(at(host, '/admin/orders'));
	await expect(field).toHaveValue('');
	await page.goForward();
	await expect(field).toHaveValue('Kund nummer tolv');
});

test('the way back to the list keeps the search and the page', async ({ page }) => {
	const order = await placed();
	await signInStaff(page);
	const list = '/admin/orders?q=Testsson&page=1';
	await page.goto(at(host, list));
	await ready(page);
	await page.getByRole('link', { name: order.number }).click();
	await button(page, 'Mark as packed').click();
	await expect(button(page, 'Send out')).toBeVisible();
	await page.getByRole('main').getByRole('link', { name: 'Orders' }).click();
	await expect(page).toHaveURL(at(host, list));
});

test('a session that has ended leads to sign-in when cancelling', async ({ page }) => {
	const order = await placed();
	await signInStaff(page);
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));
	await page.goto(at(host, `/admin/orders/${order.number}`));
	await ready(page);
	await page.getByRole('link', { name: 'Cancel order' }).click();
	const dialog = page.getByRole('dialog', { name: 'Cancel order' });
	await dialog.getByRole('radio', { name: 'Out of stock' }).check();
	await page.context().clearCookies();
	await dialog.getByRole('button', { name: 'Cancel order' }).click();
	await page.waitForURL(/\/login/);
	// What followed the answer has had time to fail.
	await page.waitForTimeout(500);
	expect(errors).toEqual([]);
	expect(await statusOf(order.id)).toBe('placed');
});

test('control characters in a search are ignored, and a missing order has a title', async ({
	page
}) => {
	const order = await placed();
	await signInStaff(page);
	const reply = await page.goto(at(host, '/admin/orders?q=%00Testsson%1F'));
	expect(reply!.status()).toBe(200);
	await expect(page.getByRole('searchbox')).toHaveValue('Testsson');
	await expect(page.getByRole('link', { name: order.number })).toBeVisible();
	await page.goto(at(host, '/admin/orders/XX-0'));
	await expect(page).toHaveTitle('The order was not found | Store admin');
});

test('works without JavaScript', async ({ browser }) => {
	const order = await placed();
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.setExtraHTTPHeaders({ 'x-forwarded-for': randomUUID() });
	const staff = await addPerson('staff', 'Anna');
	await page.goto(at(host, '/login'));
	await page.getByRole('textbox', { name: 'Email address' }).fill(staff.email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await button(page, 'Sign in').click();
	await page.goto(at(host, '/admin/orders'));
	await tab(page, 'Packed').click();
	await expect(page).toHaveURL(at(host, '/admin/orders?tab=packed'));
	await page.getByRole('searchbox').fill('testsson');
	await page.getByRole('searchbox').press('Enter');
	await expect(page).toHaveURL(at(host, '/admin/orders?tab=packed&q=testsson'));
	await page.getByRole('link', { name: 'New (1)' }).click();
	await page.getByRole('link', { name: order.number }).click();
	await button(page, 'Mark as packed').click();
	await expect(button(page, 'Send out')).toBeVisible();

	await page.getByRole('link', { name: 'Cancel order' }).click();
	await button(page, 'Cancel order').click();
	await expect(page.getByRole('main')).toContainText('Choose a reason');
	await page.getByRole('radio', { name: 'Nobody was home' }).check();
	await button(page, 'Cancel order').click();
	await expect(page.getByRole('main')).toContainText(/Cancelled today \d\d:\d\d: Nobody was home/);
	expect(await statusOf(order.id)).toBe('cancelled');
	await context.close();
});

test('emptied details leave nothing behind', async ({ page }) => {
	const order = await placed();
	await platform.query(
		'update orders set phone = null, email = null, details = null, note = null where id = $1',
		[order.id]
	);
	await signInStaff(page);
	await page.goto(at(host, `/admin/orders/${order.number}`));
	const customer = page.getByRole('region', { name: 'Customer' });
	await expect(customer).toContainText('Testgatan 1');
	await expect(customer.getByRole('link')).toHaveCount(0);
	await expect(customer).not.toContainText(/door code|Note/);
});

test('fits every width in both languages, with long texts and 40 products', async ({ page }) => {
	const long = 'Väldigtlångtnamnutanettendamellanslag'.repeat(2);
	const items = [];
	for (let i = 0; i < 40; i++) {
		const { rows } = await platform.query<{ id: string }>(
			`insert into products (tenant_id, category_id, slug, name, vat_class)
			values ($1, $2, $3, 'P', 'food') returning id`,
			[store.tenantId, store.categoryId, `p-${i}`]
		);
		items.push({ productId: rows[0].id, name: i ? `Product ${i}` : long });
	}
	const order = await placed({ items });
	await platform.query('update orders set name = $2, note = $3, details = $2 where id = $1', [
		order.id,
		long,
		`${long} ${long} ${long}`
	]);
	await signInStaff(page);
	for (const locale of ['en', 'sv']) {
		await page.context().addCookies([{ name: 'PARAGLIDE_LOCALE', value: locale, url: at(host) }]);
		for (const width of [360, 768, 1024, 1280]) {
			await page.setViewportSize({ width, height: 700 });
			for (const path of ['/admin/orders', `/admin/orders/${order.number}`]) {
				await page.goto(at(host, path));
				await ready(page);
				const where = `${locale} ${width} ${path}`;
				expect(
					await page.evaluate(() => document.documentElement.scrollWidth),
					where
				).toBeLessThanOrEqual(width);
				const cut = await page.evaluate(() =>
					[...document.querySelectorAll('main a, main p, main h1, main td, main th, main button')]
						.filter((element) => element.checkVisibility() && !element.matches('.sr-only'))
						.filter((element) => element.scrollWidth > element.clientWidth + 1)
						.map((element) => element.textContent)
				);
				expect(cut, where).toEqual([]);
			}
		}
	}
});
