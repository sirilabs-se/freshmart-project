// "My orders", cancelling and ordering again, against the built app (ORD-7 to ORD-9).
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addOrder, type TestOrder } from '../db/order-data.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';
import { ready } from './ready.ts';

const password = 'Abcdef1!';

let platform: pg.Pool;
let store: TestStore;
let host: string;
const ids: Record<string, string> = {};

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'orders');
	host = `${store.slug}.localhost`;
	await platform.query(
		`update tenant_settings set default_locale = 'en', contact_phone = '08-465 004 00',
		contact_email = 'hello@shop.example' where tenant_id = $1`,
		[store.tenantId]
	);
	const category = await addCategory(platform, store, { slug: 'fruit', name: 'Fruit' });
	for (const name of ['Apples', 'Pears', 'Gone', 'Extraordinarilylongproductnamewithoutspaces']) {
		const added = await addProduct(platform, store, {
			slug: name.toLowerCase(),
			name,
			categoryId: category
		});
		ids[name] = added.productId;
	}
	await platform.query(`update products set status = 'archived' where id = $1`, [ids.Gone]);
});
test.afterAll(async () => {
	await platform.end();
});

let ip: string;
test.beforeEach(async ({ page }) => {
	ip = randomUUID();
	await page.setExtraHTTPHeaders({ 'x-forwarded-proto': 'http', 'x-forwarded-for': ip });
});

const form = (path: string, values: Record<string, string>) =>
	request(host, path, {
		method: 'POST',
		headers: {
			origin: at(host, ''),
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'text/html',
			'x-forwarded-for': ip
		},
		body: new URLSearchParams(values).toString()
	});

/** A confirmed account, signed in on this page. */
async function signedIn(page: Page) {
	const email = `${randomUUID()}@example.com`;
	await form('/register', { email, password, confirmPassword: password, terms: 'yes' });
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1 and tenant_id = $2`,
		[email, store.tenantId]
	);
	const token = new URL(rows[0].link).searchParams.get('token')!;
	const reply = await form(`/verify-email?/confirm&token=${token}`, { token, password });
	const cookie = reply.headers['set-cookie']!.find((c) => c.startsWith('session='))!.split(';')[0];
	const [name, value] = cookie.split('=');
	await page.context().addCookies([{ name, value, url: at(host, '/') }]);
	const account = await platform.query<{ id: string }>(
		'select id from accounts where tenant_id = $1 and email = $2',
		[store.tenantId, email]
	);
	return { id: account.rows[0].id, email };
}

const items = (...names: string[]) => names.map((name) => ({ productId: ids[name], name }));
const order = (values: TestOrder) =>
	addOrder(platform, store, { items: items('Apples'), ...values });
const statusOf = async (id: string) =>
	(await platform.query<{ status: string }>('select status from orders where id = $1', [id]))
		.rows[0].status;

const main = (page: Page) => page.getByRole('main');
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const listed = (page: Page) => main(page).getByRole('heading', { level: 2 });
const cancelLink = (page: Page, number: string) =>
	page.getByRole('link', { name: `Cancel order ${number}` });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Cancel this order?' });
const confirm = (page: Page) => dialog(page).getByRole('button', { name: 'Cancel order' });
const said = (page: Page, text: string) =>
	main(page).locator('[role="status"], [role="alert"]').filter({ hasText: text });
const headerCart = (page: Page) => page.getByRole('banner').getByRole('link', { name: /^Cart, / });
const noSideways = async (page: Page) =>
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
		page.viewportSize()!.width
	);

async function open(page: Page, path: string) {
	await page.goto(at(host, path));
	await ready(page);
}

test('lists, searches and filters the orders, from the account menu', async ({ page }) => {
	const me = await signedIn(page);
	const placed = await order({ accountId: me.id });
	const done = await order({
		accountId: me.id,
		status: 'delivered',
		age: 3,
		items: items('Pears')
	});
	await order({ email: me.email });
	await open(page, '/');
	await page.getByRole('banner').getByRole('button', { name: 'Account' }).click();
	await page.getByRole('banner').getByRole('link', { name: 'Orders', exact: true }).click();
	await expect(heading(page, 'Orders')).toBeVisible();
	await expect(listed(page)).toHaveText([`Order ${placed.number}`, `Order ${done.number}`]);

	await main(page).getByRole('searchbox').fill('pear');
	await main(page).getByRole('button', { name: 'Search' }).click();
	await expect(listed(page)).toHaveText([`Order ${done.number}`]);
	expect(page.url()).toContain('q=pear');
	await main(page).getByRole('combobox', { name: 'Status' }).selectOption('processing');
	await main(page).getByRole('button', { name: 'Search' }).click();
	await expect(main(page).getByText('No orders found.')).toBeVisible();
});

test('says when there are no orders at all', async ({ page }) => {
	await signedIn(page);
	await open(page, '/account/orders');
	await expect(main(page).getByText('You have no orders yet.')).toBeVisible();
});

test("another customer's order and an unknown number look alike", async ({ page }) => {
	const theirs = await order({ accountId: (await signedIn(page)).id });
	await page.context().clearCookies();
	await signedIn(page);
	const pages = [];
	for (const number of [theirs.number, 'NOSUCH1']) {
		const reply = await page.goto(at(host, `/account/orders/${number}`));
		expect(reply!.status()).toBe(404);
		pages.push(await main(page).innerText());
	}
	expect(pages[0]).toBe(pages[1]);
});

test('shows an order whose contact details are gone', async ({ page }) => {
	const me = await signedIn(page);
	const mine = await order({ accountId: me.id, status: 'delivered' });
	await platform.query(
		'update orders set phone = null, email = null, details = null, note = null where id = $1',
		[mine.id]
	);
	const reply = await page.goto(at(host, `/account/orders/${mine.number}`));
	expect(reply!.status()).toBe(200);
	await expect(heading(page, `Order ${mine.number}`)).toBeVisible();
	await expect(main(page)).toContainText('Testgatan 1');
	await expect(main(page)).not.toContainText(/null|undefined/);
});

test('cancels from the list, by keyboard, with the focus on the message', async ({ page }) => {
	const me = await signedIn(page);
	const mine = await order({ accountId: me.id });
	await open(page, '/account/orders');
	await cancelLink(page, mine.number).focus();
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toContainText(
		`Order ${mine.number} will not be delivered. This cannot be undone.`
	);
	await confirm(page).focus();
	await page.keyboard.press('Enter');
	const message = said(page, `Order ${mine.number} is cancelled.`);
	await expect(message).toBeFocused();
	await expect(cancelLink(page, mine.number)).toHaveCount(0);
	expect(await statusOf(mine.id)).toBe('cancelled');
});

test('the order page does not ask a cancelled order to be paid', async ({ page }) => {
	const me = await signedIn(page);
	const mine = await order({ accountId: me.id });
	await open(page, `/account/orders/${mine.number}`);
	await expect(main(page).getByText('Pay on delivery')).toBeVisible();
	await cancelLink(page, mine.number).click();
	await confirm(page).click();
	await expect(said(page, 'is cancelled.')).toBeFocused();
	await expect(main(page).getByText('Nothing to pay')).toBeVisible();
	await expect(main(page).getByText('Pay on delivery')).toHaveCount(0);
});

test('says how to reach the store when it has packed the order meanwhile', async ({ page }) => {
	const me = await signedIn(page);
	const mine = await order({ accountId: me.id });
	await open(page, `/account/orders/${mine.number}`);
	await cancelLink(page, mine.number).click();
	await platform.query(`update orders set status = 'packed' where id = $1`, [mine.id]);
	await confirm(page).click();
	const message = said(page, "The store has already packed your order, so it can't be cancelled");
	await expect(message).toBeFocused();
	await expect(message.getByRole('link', { name: '08-465 004 00' })).toBeVisible();
	await expect(message.getByRole('link', { name: 'hello@shop.example' })).toBeVisible();
	// The page shows the order as it is now.
	await expect(cancelLink(page, mine.number)).toHaveCount(0);
	await expect(main(page).getByText('To change or cancel your order')).toBeVisible();
});

test('a lost connection says so, and cancelling and ordering again still work', async ({
	page
}) => {
	const me = await signedIn(page);
	const mine = await order({ accountId: me.id });
	const done = await order({ accountId: me.id, status: 'delivered', age: 1 });
	await open(page, '/account/orders');
	await page.route(
		(url) => url.search.includes('/cancel'),
		(route) => route.abort(),
		{ times: 1 }
	);
	await cancelLink(page, mine.number).click();
	await confirm(page).click();
	await expect(said(page, 'We could not reach the store.')).toBeFocused();
	expect(await statusOf(mine.id)).toBe('placed');
	await cancelLink(page, mine.number).click();
	await confirm(page).click();
	await expect(said(page, 'is cancelled.')).toBeVisible();

	await page.route('**/cart/data', (route) => route.abort(), { times: 1 });
	const again = page.getByRole('button', { name: `Order again: ${done.number}` });
	await again.click();
	await expect(main(page).getByRole('alert')).toContainText('Check your cart');
	await again.click();
	await expect(said(page, '1 item added to the cart.')).toBeVisible();
});

test('ordering again adds once for a double click, and names what is missing', async ({ page }) => {
	const me = await signedIn(page);
	const done = await order({
		accountId: me.id,
		status: 'delivered',
		items: items('Apples', 'Gone')
	});
	await open(page, '/account/orders');
	let sent = 0;
	await page.route('**/cart/data', async (route) => {
		if (route.request().method() === 'POST') sent++;
		await new Promise((resolve) => setTimeout(resolve, 400));
		await route.continue();
	});
	await page.getByRole('button', { name: `Order again: ${done.number}` }).dblclick();
	await expect(said(page, 'Not available now: Gone')).toBeVisible();
	await expect(said(page, '1 item added to the cart.')).toBeVisible();
	await expect(headerCart(page)).toHaveAccessibleName(/1 item/);
	expect(sent).toBe(1);
});

test('home offers the last delivered order again, not a newer cancelled one', async ({ page }) => {
	const me = await signedIn(page);
	await order({
		accountId: me.id,
		status: 'delivered',
		age: 5,
		items: items('Apples', 'Pears', 'Gone')
	});
	await order({ accountId: me.id, status: 'cancelled', items: items('Pears') });
	await open(page, '/');
	const section = page.getByRole('region', { name: 'Order again' });
	await expect(section.getByRole('heading', { level: 3 })).toHaveText(['Apples', 'Pears']);
	await section.getByRole('button', { name: 'Add all 2 to cart' }).click();
	await expect(said(page, '2 items added to the cart.')).toBeVisible();
	await expect(headerCart(page)).toHaveAccessibleName(/2 items/);
	await section.getByRole('link', { name: 'All previous orders' }).click();
	await expect(heading(page, 'Orders')).toBeVisible();
});

test('home shows no such section without a delivered order', async ({ page }) => {
	const me = await signedIn(page);
	await order({ accountId: me.id });
	await open(page, '/');
	await expect(page.getByRole('region', { name: 'Order again' })).toHaveCount(0);
});

test('a guest cancels from the private link', async ({ page }) => {
	const mine = await order({});
	await open(page, `/o/${mine.token}`);
	await expect(page.getByRole('button', { name: 'Order again' })).toHaveCount(0);
	await cancelLink(page, mine.number).click();
	await confirm(page).click();
	await expect(said(page, `Order ${mine.number} is cancelled.`)).toBeFocused();
	expect(await statusOf(mine.id)).toBe('cancelled');
});

test('a wrong or an expired link cannot cancel', async () => {
	const old = await order({ age: 91 });
	for (const token of [old.token, 'x'.repeat(43)]) {
		expect((await form(`/o/${token}?/cancel`, { number: old.number })).status).toBe(404);
	}
	expect(await statusOf(old.id)).toBe('placed');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a guest is asked on the page, and cancels', async ({ page }) => {
		const mine = await order({});
		await page.goto(at(host, `/o/${mine.token}`));
		await cancelLink(page, mine.number).click();
		await expect(main(page).getByText('This cannot be undone.')).toBeVisible();
		await main(page).getByRole('button', { name: 'Cancel order' }).click();
		await expect(said(page, `Order ${mine.number} is cancelled.`)).toBeVisible();
		expect(await statusOf(mine.id)).toBe('cancelled');
	});

	test('search, filter, pages, cancel and order again work', async ({ page }) => {
		const me = await signedIn(page);
		for (let i = 0; i < 21; i++) {
			await order({ accountId: me.id, status: 'delivered', age: 30 - i, items: items('Pears') });
		}
		const mine = await order({ accountId: me.id });
		await page.goto(at(host, '/account/orders'));
		await main(page).getByRole('searchbox').fill('pears');
		await main(page).getByRole('combobox', { name: 'Status' }).selectOption('delivered');
		await main(page).getByRole('button', { name: 'Search' }).click();
		await expect(main(page).getByText('Page 1 of 2')).toBeVisible();
		await main(page).getByRole('link', { name: 'Next' }).click();
		await expect(main(page).getByText('Page 2 of 2')).toBeVisible();
		await expect(listed(page)).toHaveCount(1);
		await expect(main(page).getByRole('searchbox')).toHaveValue('pears');

		await main(page)
			.getByRole('button', { name: /^Order again: / })
			.click();
		await expect(heading(page, 'Your cart')).toBeVisible();
		await expect(main(page).getByText('1 item added to the cart.')).toBeVisible();

		await page.goto(at(host, '/account/orders?status=processing'));
		await cancelLink(page, mine.number).click();
		await main(page).getByRole('button', { name: 'Cancel order' }).click();
		await expect(said(page, `Order ${mine.number} is cancelled.`)).toBeVisible();
		expect(page.url()).toContain('status=processing');
	});
});

for (const [width, locale] of [
	[360, 'en'],
	[360, 'sv'],
	[1024, 'sv']
] as const) {
	test(`the pages fit at ${width} px in ${locale}`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		const me = await signedIn(page);
		const long = items('Extraordinarilylongproductnamewithoutspaces', 'Apples', 'Pears');
		const mine = await order({ accountId: me.id, items: long });
		await order({ accountId: me.id, status: 'delivered', age: 2, items: long });
		await order({ accountId: me.id, status: 'packed', age: 3 });
		await page
			.context()
			.addCookies([{ name: 'PARAGLIDE_LOCALE', value: locale, url: at(host, '/') }]);
		for (const path of ['/', '/account/orders', `/account/orders/${mine.number}`]) {
			await open(page, path);
			await noSideways(page);
		}
		const name = locale === 'sv' ? 'Avboka beställning' : 'Cancel order';
		await page.getByRole('link', { name: `${name} ${mine.number}` }).click();
		await noSideways(page);
	});
}
