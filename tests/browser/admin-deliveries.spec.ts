// Deliveries, the payment sheet and "Correct payment", against the built app (ADM-3, PAY-2 to
// PAY-5).
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addOrder, type TestOrder } from '../db/order-data.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at } from './http.ts';
import { ready as shopReady } from './ready.ts';

const password = 'Abcdef1!';
const phoneScreen = { width: 360, height: 740 };

let platform: pg.Pool;
let store: TestStore;
let host: string;

test.beforeAll(() => {
	platform = platformPool();
});
test.afterAll(async () => {
	await platform.end();
});

// A store of its own for each test, so that the orders are known.
test.beforeEach(async ({ page }) => {
	store = await addStore(platform, 'deliveries');
	host = `${store.slug}.localhost`;
	await platform.query(
		`update tenant_settings set default_locale = 'en', legal_name = 'Shop AB',
		org_number = '556000-0000', contact_email = 'hello@shop.example' where tenant_id = $1`,
		[store.tenantId]
	);
	await platform.query('delete from orders where tenant_id = $1', [store.tenantId]);
	await page.setExtraHTTPHeaders({
		'x-forwarded-proto': 'http',
		'x-forwarded-for': randomUUID()
	});
});

async function addStaff(role: 'staff' | 'owner') {
	const email = `${randomUUID()}@example.com`;
	await platform.query(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role, first_name, last_name)
		values ($1, $2, $3, now(), $4, 'Anna', 'Berg')`,
		[store.tenantId, email, await hashPassword(password), role]
	);
	return email;
}

const ready = (page: Page) => page.waitForLoadState('networkidle');
const heading = (page: Page, name: string | RegExp) =>
	page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string | RegExp) =>
	page.getByRole('button', { name, exact: typeof name === 'string' });
const link = (page: Page, name: string | RegExp) =>
	page.getByRole('link', { name, exact: typeof name === 'string' });
const sheet = (page: Page) => page.getByRole('dialog');
const correction = (page: Page) => page.getByRole('dialog', { name: 'Correct payment' });
const radio = (page: Page, name: RegExp) => page.getByRole('radio', { name });
const history = (page: Page) => page.getByRole('region', { name: 'History' }).getByRole('listitem');

async function signIn(page: Page, role: 'staff' | 'owner' = 'staff') {
	const email = await addStaff(role);
	await page.context().clearCookies();
	await page.goto(at(host, '/login'));
	await ready(page);
	await page.getByRole('textbox', { name: 'Email address' }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(host, '/'));
}

/** An order that is out, with the event "placed". */
async function out(order: TestOrder = {}) {
	const added = await addOrder(platform, store, {
		status: 'out_for_delivery',
		items: [{ productId: store.productId, name: 'Oat milk', quantity: 1 }],
		...order
	});
	await platform.query(
		`insert into order_events (tenant_id, order_id, type, created_at)
		values ($1, $2, 'placed', now() - interval '1 minute')`,
		[store.tenantId, added.id]
	);
	return added;
}

const stored = async (id: string) =>
	(
		await platform.query<Record<string, unknown>>(
			`select status, payment_method, collected_ore, cancel_reason from orders where id = $1`,
			[id]
		)
	).rows[0];
const eventCount = async (id: string) =>
	(await platform.query('select 1 from order_events where order_id = $1', [id])).rowCount;

test('a guest order is delivered and paid on a phone', async ({ page }) => {
	await page.setViewportSize(phoneScreen);
	await platform.query(
		`update delivery_areas set postcode_prefix = '12' where tenant_id = $1 and branch_id = $2`,
		[store.tenantId, store.branchId]
	);
	await platform.query('update branches set delivery_fee_ore = 4900 where id = $1', [
		store.branchId
	]);
	const category = await addCategory(platform, store, { slug: 'fruit', name: 'Fruit' });
	await addProduct(
		platform,
		store,
		{ slug: 'apples', name: 'Apples', categoryId: category },
		{ priceOre: 2050, offer: null }
	);

	await page.goto(at(host, '/p/apples'));
	await shopReady(page);
	await button(page, 'Add Apples to cart').click();
	await expect(link(page, /^Cart, 1 item/)).toBeVisible();
	await page.goto(at(host, '/checkout'));
	await shopReady(page);
	for (const [label, value] of [
		['Street and number', 'Testgatan 1'],
		['Postcode', '123 45'],
		['City', 'Stad'],
		['Full name', 'Carl Kund'],
		['Email', `${randomUUID()}@example.com`],
		['Phone', `070${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`]
	]) {
		await page.getByRole('textbox', { name: label, exact: true }).fill(value);
	}
	await button(page, 'Order and pay on delivery').click();
	await expect(heading(page, 'Thank you, your order is placed')).toBeVisible();
	const orderLink = page.url().split('?')[0];

	await signIn(page);
	const { rows } = await platform.query<{ number: string }>(
		'select number from orders where tenant_id = $1',
		[store.tenantId]
	);
	await page.goto(at(host, `/admin/orders/${rows[0].number}`));
	await ready(page);
	await button(page, 'Mark as packed').click();
	await button(page, 'Send out').click();
	await expect(link(page, 'Deliver and take payment')).toBeVisible();

	await page.goto(at(host, '/admin/deliveries'));
	await ready(page);
	await expect(page.getByRole('heading', { level: 2, name: /Postcode 123 45/ })).toBeVisible();
	const map = link(page, /^Map/);
	await expect(map).toHaveAttribute(
		'href',
		`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Testgatan 1, 123 45 Stad')}`
	);
	await expect(map).toHaveAttribute('rel', 'noopener noreferrer');
	await expect(map).toHaveAttribute('target', '_blank');
	await expect(link(page, /^Call/)).toHaveAttribute('href', /^tel:\+46/);

	await link(page, /^Deliver ?:/).click();
	const confirm = button(page, 'Confirm paid');
	await expect(confirm).toBeDisabled();
	await expect(radio(page, /^Card/)).not.toBeChecked();
	await expect(radio(page, /^Cash/)).not.toBeChecked();
	await radio(page, /^Cash: 70.00 SEK/).check();
	await confirm.click();
	await expect(sheet(page)).toBeHidden();
	await expect(page.getByRole('status').filter({ hasText: 'is delivered' }).first()).toBeAttached();
	await expect(heading(page, 'Deliveries')).toBeFocused();
	await expect(page.getByRole('heading', { name: 'Nothing to deliver' })).toBeVisible();

	await page.context().clearCookies();
	await page.goto(orderLink);
	await expect(page.getByRole('main')).toContainText('Paid by cash: 70.00 SEK');
});

test('a sheet keeps the choice without a connection, and a lost answer pays once', async ({
	page
}) => {
	const order = await out();
	await signIn(page);
	await page.goto(at(host, '/admin/deliveries'));
	await ready(page);
	await link(page, /^Deliver ?:/).click();
	await radio(page, /^Card: 69.00 SEK/).check();

	await page.context().setOffline(true);
	await button(page, 'Confirm paid').click();
	await expect(sheet(page).getByRole('alert')).toContainText('Could not save');
	await expect(radio(page, /^Card/)).toBeChecked();
	await page.context().setOffline(false);

	// The server saves it, and the answer never arrives.
	await page.route('**/deliver?/deliver', async (route) => {
		await route.fetch();
		await route.abort();
	});
	await button(page, 'Confirm paid').click();
	await expect(sheet(page).getByRole('alert')).toContainText('Could not save');
	await expect.poll(async () => (await stored(order.id)).status).toBe('delivered');
	await page.unroute('**/deliver?/deliver');

	await button(page, 'Confirm paid').click();
	await expect(sheet(page)).toBeHidden();
	expect(await eventCount(order.id)).toBe(2);
});

test('an amount added to the form by hand is ignored', async ({ page }) => {
	const order = await out();
	await signIn(page);
	await page.goto(at(host, `/admin/orders/${order.number}/deliver`));
	await ready(page);
	await page.locator('form[action="?/deliver"]').evaluate((form) => {
		for (const name of ['amountOre', 'collected_ore', 'amount']) {
			const input = form.appendChild(document.createElement('input'));
			input.type = 'hidden';
			input.name = name;
			input.value = '1';
		}
	});
	await radio(page, /^Card/).check();
	await button(page, 'Confirm paid').click();
	await expect.poll(async () => (await stored(order.id)).status).toBe('delivered');
	expect(await stored(order.id)).toMatchObject({ collected_ore: 6900 });
});

test('"Could not deliver" cancels with a reason', async ({ page }) => {
	const order = await out();
	await signIn(page);
	await page.goto(at(host, '/admin/deliveries'));
	await ready(page);
	await link(page, /^Deliver ?:/).click();
	await button(page, 'Could not deliver').click();
	await expect(sheet(page).getByRole('radio')).toHaveCount(4);
	await expect(sheet(page).getByRole('radio').first()).toBeFocused();
	await button(page, 'Cancel order').click();
	await expect(sheet(page)).toContainText('Choose a reason');
	await radio(page, /^Nobody was home/).check();
	await button(page, 'Cancel order').click();
	await expect(sheet(page)).toBeHidden();
	await expect(page.getByRole('heading', { name: 'Nothing to deliver' })).toBeVisible();
	expect(await stored(order.id)).toMatchObject({ status: 'cancelled', cancel_reason: 'not_home' });
});

test('a sheet on an order that someone else delivered saves nothing', async ({ page }) => {
	const order = await out();
	await signIn(page);
	await page.goto(at(host, '/admin/deliveries'));
	await ready(page);
	await link(page, /^Deliver ?:/).click();
	await platform.query(`update orders set status = 'cancelled' where id = $1`, [order.id]);
	await platform.query(
		`insert into order_events (tenant_id, order_id, type, actor_name, created_at)
		values ($1, $2, 'cancelled', 'Bo Ek', now())`,
		[store.tenantId, order.id]
	);
	await radio(page, /^Card/).check();
	await button(page, 'Confirm paid').click();
	await expect(sheet(page).getByRole('alert')).toContainText('This order was changed by Bo.');
	await link(page, 'Reload').click();
	await expect(page.getByRole('heading', { name: 'Nothing to deliver' })).toBeVisible();
	expect(await eventCount(order.id)).toBe(2);
});

test('by keyboard, the sheet gives the focus back when it is closed', async ({ page }) => {
	await out();
	await signIn(page);
	await page.goto(at(host, '/admin/deliveries'));
	await ready(page);
	const deliver = link(page, /^Deliver ?:/);
	await deliver.focus();
	await page.keyboard.press('Enter');
	await expect(sheet(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toBeHidden();
	await expect(deliver).toBeFocused();
});

test('an owner corrects a payment from the order page; staff cannot', async ({ page }) => {
	const order = await out();
	await signIn(page, 'owner');
	await page.goto(at(host, `/admin/orders/${order.number}`));
	await ready(page);
	await link(page, 'Deliver and take payment').click();
	await radio(page, /^Card/).check();
	await button(page, 'Confirm paid').click();
	await expect(page.getByRole('main')).toContainText('Paid by card: 69.00 SEK');

	await link(page, 'Correct payment').click();
	await expect(correction(page).getByRole('radio', { name: /^Card/ })).toBeDisabled();
	await expect(correction(page).getByRole('radio', { name: /^Cash/ })).toBeChecked();
	await button(page, 'Save correction').click();
	await expect(correction(page)).toContainText('Write why the payment is corrected');
	const comment = page.getByRole('textbox', { name: 'Comment' });
	await expect(comment).toBeFocused();
	await comment.fill('Paid with notes');
	await button(page, 'Save correction').click();
	await expect(correction(page)).toBeHidden();
	await expect(page.getByRole('main')).toContainText('Paid in cash: 69.00 SEK');
	await expect(history(page).first()).toContainText(
		'Anna Berg corrected the payment from card to cash: “Paid with notes”'
	);

	await signIn(page, 'staff');
	await page.goto(at(host, `/admin/orders/${order.number}`));
	await ready(page);
	await expect(link(page, 'Correct payment')).toHaveCount(0);
	const refused = await page.evaluate(async (path) => {
		const reply = await fetch(`${path}?/correct`, {
			method: 'POST',
			headers: { 'x-sveltekit-action': 'true', accept: 'application/json' },
			body: new URLSearchParams({ method: 'card', comment: 'No', seen: '' })
		});
		return reply.status;
	}, `/admin/orders/${order.number}`);
	expect(refused).toBe(403);
	expect(await stored(order.id)).toMatchObject({ payment_method: 'cash' });
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false, viewport: phoneScreen });

	test('an order is delivered and corrected, or not delivered', async ({ page }) => {
		const order = await out();
		const missed = await out();
		const email = await addStaff('owner');
		await page.goto(at(host, '/login'));
		await page.getByRole('textbox', { name: 'Email address' }).fill(email);
		await page.getByLabel('Password', { exact: true }).fill(password);
		await button(page, 'Sign in').click();

		await page.goto(at(host, '/admin/deliveries'));
		await link(page, new RegExp(`^Deliver ?: ${order.number}`)).click();
		await expect(heading(page, `Order ${order.number}`)).toBeVisible();
		await radio(page, /^Cash/).check();
		await button(page, 'Confirm paid').click();
		await expect(
			page.getByRole('status').filter({ hasText: 'is delivered and paid' })
		).toBeVisible();

		await page.goto(at(host, `/admin/orders/${order.number}`));
		await link(page, 'Correct payment').click();
		await page.getByRole('textbox', { name: 'Comment' }).fill('Paid by card after all');
		await button(page, 'Save correction').click();
		await expect(page.getByRole('main')).toContainText('Paid by card: 69.00 SEK');

		await page.goto(at(host, `/admin/orders/${missed.number}/deliver`));
		await radio(page, /^The customer refused/).check();
		await button(page, 'Cancel order').click();
		await expect(page.getByRole('status').filter({ hasText: 'is cancelled' })).toBeVisible();
		expect(await stored(missed.id)).toMatchObject({ cancel_reason: 'refused' });
	});
});

for (const locale of ['en', 'sv']) {
	test(`fits every width in ${locale}, with long texts`, async ({ page }) => {
		const long = 'Väldigtlångtnamnutanettendamellanslag'.repeat(2);
		const order = await out();
		await platform.query(
			'update orders set name = $2, street = $2, details = $2, note = $3 where id = $1',
			[order.id, long, `${long} ${long} ${long}`]
		);
		await signIn(page);
		await page.context().addCookies([{ name: 'PARAGLIDE_LOCALE', value: locale, url: at(host) }]);
		for (const width of [360, 768, 1024, 1280]) {
			await page.setViewportSize({ width, height: 700 });
			for (const path of ['/admin/deliveries', `/admin/orders/${order.number}/deliver`]) {
				await page.goto(at(host, path));
				await ready(page);
				const where = `${locale} ${width} ${path}`;
				const measure = () =>
					page.evaluate(() => ({
						wider: document.documentElement.scrollWidth - window.innerWidth,
						cut: [...document.querySelectorAll('main a, main p, main h1, main span, dialog *')]
							.filter((element) => element.checkVisibility() && !element.closest('.sr-only'))
							.filter((element) => element.clientWidth > 0)
							.filter((element) => element.scrollWidth > element.clientWidth + 1)
							.map((element) => element.textContent)
					}));
				expect(await measure(), where).toEqual({ wider: 0, cut: [] });
				if (path !== '/admin/deliveries') continue;
				await link(page, /^(Deliver|Leverera) ?:/).click();
				await expect(sheet(page)).toBeVisible();
				expect(await measure(), `${where} sheet`).toEqual({ wider: 0, cut: [] });
				await page.keyboard.press('Escape');
				await expect(sheet(page)).toBeHidden();
			}
		}
	});
}
