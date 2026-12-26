// The cart against the built app: cards, the product page, the drawer and the cart page (CRT-1,
// CRT-2, CAT-6).
import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type pg from 'pg';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';
import { ready } from './ready.ts';

const password = 'Abcdef1!';

let platform: pg.Pool;
let store: TestStore;
let other: TestStore;
let host: string;
const ids: Record<string, string> = {};

async function shop(label: string) {
	const made = await addStore(platform, label);
	await platform.query("update tenant_settings set default_locale = 'en' where tenant_id = $1", [
		made.tenantId
	]);
	await platform.query(
		'update branches set delivery_fee_ore = 4900, free_delivery_from_ore = 50000 where id = $1',
		[made.branchId]
	);
	return made;
}

test.beforeAll(async () => {
	platform = platformPool();
	store = await shop('cart');
	other = await shop('cart-other');
	host = `${store.slug}.localhost`;
	const fruit = await addCategory(platform, store, { slug: 'fruit', name: 'Fruit' });
	for (const [slug, name] of [
		['apples', 'Apples'],
		['pears', 'Pears'],
		['plums', 'Plums'],
		['figs', 'Figs']
	]) {
		const added = await addProduct(platform, store, { slug, name, categoryId: fruit });
		ids[slug] = added.productId;
	}
});
test.afterAll(async () => {
	await platform.end();
});

// Each test is a visitor of its own, so that no test uses up another's limits.
let ip: string;
test.beforeEach(async ({ page }) => {
	ip = randomUUID();
	await page.setExtraHTTPHeaders({ 'x-forwarded-proto': 'http', 'x-forwarded-for': ip });
});

const form = (
	path: string,
	values: Record<string, string>,
	headers: Record<string, string> = {},
	to = host
) =>
	request(to, path, {
		method: 'POST',
		headers: {
			origin: at(to, ''),
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'text/html',
			'x-forwarded-for': ip,
			...headers
		},
		body: new URLSearchParams(values).toString()
	});

/** A guest with one of each product, as the cookie to send. */
async function guestWith(...slugs: string[]) {
	let cookie = '';
	for (const slug of slugs) {
		const reply = await form('/cart/data', { change: 'add', product: ids[slug] }, { cookie });
		cookie = reply.headers['set-cookie']!.find((c) => c.startsWith('cart='))!.split(';')[0];
	}
	return cookie;
}

const useCookie = (page: Page, cookie: string) =>
	page.context().addCookies([{ name: 'cart', value: cookie.split('=')[1], url: at(host, '/') }]);

async function carts(tenantId = store.tenantId) {
	const { rows } = await platform.query<{ id: string }>(
		'select id from carts where tenant_id = $1 order by id',
		[tenantId]
	);
	return rows;
}

/** A confirmed account over plain HTTP. */
async function account() {
	const email = `${randomUUID()}@example.com`;
	await form('/register', { email, password, confirmPassword: password, terms: 'yes' });
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1 and tenant_id = $2`,
		[email, store.tenantId]
	);
	const token = new URL(rows[0].link).searchParams.get('token')!;
	await form(`/verify-email?/confirm&token=${token}`, { token, password });
	return email;
}

const button = (page: Page | Locator, name: string) =>
	page.getByRole('button', { name, exact: true });
const link = (page: Page | Locator, name: string) => page.getByRole('link', { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const quantityOf = (page: Page | Locator, name: string) =>
	page.getByRole('group', { name: `Quantity of ${name}` });
const headerCart = (page: Page) => page.getByRole('banner').getByRole('link', { name: /^Cart, / });
const drawer = (page: Page) => page.getByRole('dialog', { name: 'Your cart' });
/** The cart's lines, on the page or in the drawer. */
const lines = (page: Page, within: Page | Locator = page) =>
	within
		.getByRole('listitem')
		.filter({ has: page.getByRole('button', { name: /^Remove (?!one)/ }) });

async function noSidewaysScroll(page: Page) {
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

/** Presses Tab until the element has the focus. */
async function tabTo(page: Page, target: Locator) {
	for (let i = 0; i < 80; i++) {
		if (await target.evaluate((element) => element === document.activeElement)) return;
		await page.keyboard.press('Tab');
	}
	throw new Error(`Tab never reached ${String(target)}`);
}

async function press(page: Page, target: Locator) {
	await tabTo(page, target);
	await page.keyboard.press('Enter');
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
		test.use({ javaScriptEnabled });

		for (const width of [360, 1280]) {
			test.describe(`at ${width} px`, () => {
				test.use({ viewport: { width, height: 800 } });

				test('cards, the product page, the drawer and the cart page, by keyboard', async ({
					page
				}) => {
					await page.goto(at(host, '/c/fruit'));
					await ready(page, javaScriptEnabled);
					await press(page, button(page, 'Add Apples to cart'));
					await expect(quantityOf(page, 'Apples')).toContainText('1');
					await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 1 item, /);
					expect(new URL(page.url()).pathname).toBe('/c/fruit');
					const more = button(page, 'Add one more Apples');
					if (javaScriptEnabled) {
						await expect(more).toBeFocused();
						await expect(page.getByRole('status').filter({ hasText: 'added' })).toContainText(
							'Apples added to cart'
						);
					}
					await press(page, more);
					await expect(quantityOf(page, 'Apples')).toContainText('2');
					await press(page, button(page, 'Remove one Apples'));
					await expect(quantityOf(page, 'Apples')).toContainText('1');
					await noSidewaysScroll(page);

					await page.goto(at(host, '/p/pears'));
					await ready(page, javaScriptEnabled);
					await press(page, button(page, 'Add Pears to cart'));
					await expect(quantityOf(page, 'Pears').first()).toContainText('1');
					await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 2 items, /);
					await noSidewaysScroll(page);

					await press(page, headerCart(page));
					if (javaScriptEnabled) {
						await expect(drawer(page)).toBeVisible();
						await expect(lines(page, drawer(page))).toHaveCount(2);
						await press(page, button(drawer(page), 'Add one more Pears'));
						await expect(quantityOf(drawer(page), 'Pears')).toContainText('2');
						await expect(button(drawer(page), 'Add one more Pears')).toBeFocused();
						await expect(drawer(page).getByRole('status').first()).toHaveText('Pears: 2 in cart');
						await press(page, button(drawer(page), 'Remove Pears'));
						await expect(lines(page, drawer(page))).toHaveCount(1);
						// Its button is gone: the focus goes to the button that closes the drawer.
						await expect(button(drawer(page), 'Close')).toBeFocused();
						await noSidewaysScroll(page);
						await press(page, link(drawer(page), 'View cart'));
					}
					await expect(heading(page, 'Your cart')).toBeVisible();
					await ready(page, javaScriptEnabled);
					await expect(page.getByText('You pay when the order arrives')).toBeVisible();
					await expect(page.getByRole('main').getByText(/more for free delivery/)).toBeVisible();
					await noSidewaysScroll(page);

					await press(page, button(page, 'Add one more Apples'));
					await expect(quantityOf(page, 'Apples')).toContainText('2');
					await press(page, button(page, 'Remove one Apples'));
					await press(page, button(page, 'Remove one Apples'));
					await expect(quantityOf(page, 'Apples')).toHaveCount(0);
					if (javaScriptEnabled) {
						await expect(heading(page, 'Your cart')).toBeFocused();
					} else {
						await press(page, button(page, 'Remove Pears'));
					}
					await expect(page.getByText('Your cart is empty')).toBeVisible();

					await page.goto(at(host, '/p/apples'));
					await ready(page, javaScriptEnabled);
					await press(page, button(page, 'Add Apples to cart'));
					await expect(quantityOf(page, 'Apples').first()).toBeVisible();
					await page.goto(at(host, '/cart'));
					await ready(page, javaScriptEnabled);
					// Asks first.
					await press(page, link(page, 'Clear cart'));
					const asking = javaScriptEnabled
						? page.getByRole('dialog', { name: 'Clear your cart?' })
						: page.getByRole('region', { name: 'Clear your cart?' });
					await expect(asking).toBeVisible();
					await expect(lines(page)).toHaveCount(1);
					await press(page, button(asking, 'Clear cart'));
					await expect(page.getByText('Your cart is empty')).toBeVisible();
					if (javaScriptEnabled) await expect(heading(page, 'Your cart')).toBeFocused();
					await noSidewaysScroll(page);
				});
			});
		}

		test('a limit is said', async ({ page }) => {
			const cookie = await guestWith('apples');
			await platform.query(
				`update cart_items set quantity = 99 where product_id = $1 and tenant_id = $2`,
				[ids.apples, store.tenantId]
			);
			await useCookie(page, cookie);
			await page.goto(at(host, '/cart'));
			await ready(page, javaScriptEnabled);
			await button(page, 'Add one more Apples').click();
			await expect(
				page.getByText('You can buy at most 99 of one product.').filter({ visible: true }).first()
			).toBeVisible();
			await expect(quantityOf(page, 'Apples')).toContainText('99');
		});
	});
}

test('looking makes no cart and no cookie, and a cart survives a closed browser', async ({
	page,
	browser
}) => {
	const before = await carts();
	for (const path of ['/', '/c/fruit', '/p/apples', '/cart', '/cart/data']) {
		const reply = await page.goto(at(host, path));
		expect([path, reply!.status()]).toEqual([path, 200]);
	}
	expect(await page.context().cookies()).toEqual([]);
	expect(await carts()).toEqual(before);

	await page.goto(at(host, '/c/fruit'));
	await ready(page, true);
	await button(page, 'Add Apples to cart').click();
	await expect(quantityOf(page, 'Apples')).toBeVisible();
	const [cookie] = await page.context().cookies();
	expect(cookie).toMatchObject({ name: 'cart', httpOnly: true, sameSite: 'Lax', path: '/' });
	const days = (cookie.expires - Date.now() / 1000) / 86_400;
	expect(days).toBeGreaterThan(29.9);
	expect(days).toBeLessThanOrEqual(30);

	// A new browser with what the old one kept: only cookies with a time of their own.
	const kept = (await page.context().cookies()).filter((c) => c.expires > 0);
	const reopened = await browser.newContext();
	await reopened.addCookies(kept);
	const again = await reopened.newPage();
	await again.goto(at(host, '/cart'));
	await expect(quantityOf(again, 'Apples')).toContainText('1');
	await reopened.close();
});

test('the cookie is renewed by each change, and confirming an address adds the cart', async () => {
	const cookie = await guestWith('apples');
	const changed = await form('/cart/data', { change: 'add', product: ids.apples }, { cookie });
	expect(changed.headers['set-cookie']!.join()).toMatch(/cart=[^;]+; Max-Age=2592000;/);

	const email = `${randomUUID()}@example.com`;
	await form('/register', { email, password, confirmPassword: password, terms: 'yes' });
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1 and tenant_id = $2`,
		[email, store.tenantId]
	);
	const token = new URL(rows[0].link).searchParams.get('token')!;
	const reply = await form(
		`/verify-email?/confirm&token=${token}`,
		{ token, password },
		{ cookie }
	);
	expect(reply.headers['set-cookie']!.join()).toMatch(/cart=;[^,]*Max-Age=0/);
	const { rows: added } = await platform.query(
		`select i.quantity from cart_items i join carts c on c.id = i.cart_id
		join accounts a on a.id = c.account_id where a.email = $1 and a.tenant_id = $2`,
		[email, store.tenantId]
	);
	expect(added).toEqual([{ quantity: 2 }]);
});

test('a page loaded while a change is being saved does not hide the change', async ({ page }) => {
	const cookie = await guestWith('apples');
	await useCookie(page, cookie);
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(at(host, '/p/apples'));
	await ready(page, true);

	// The change waits for the cart; reading it does not.
	const holder = await platform.connect();
	try {
		await holder.query('begin');
		await holder.query('select id from carts where tenant_id = $1 for update', [store.tenantId]);
		const saved = page.waitForResponse((reply) => reply.request().method() === 'POST');
		await button(page, 'Add one more Apples').first().press('Enter');
		// To the cart page without a reload, as a link would.
		await page.evaluate(() => {
			const to = document.body.appendChild(document.createElement('a'));
			to.href = '/cart';
			to.click();
		});
		await expect(heading(page, 'Your cart')).toBeVisible();
		await expect(quantityOf(page, 'Apples')).toContainText('1');
		await holder.query('commit');
		await saved;
	} finally {
		await holder.query('rollback');
		holder.release();
	}
	await expect(quantityOf(page, 'Apples')).toContainText('2');
	await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 2 items/);
	// The button that had the focus is gone, which is no error.
	expect(errors).toEqual([]);
});

test('a page reached with Back shows the cart as it is now', async ({ page }) => {
	const cookie = await guestWith('apples');
	await useCookie(page, cookie);
	await page.goto(at(host, '/c/fruit'));
	await ready(page, true);
	await button(page, 'Add one more Apples').click();
	await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 2 items/);
	await page.goto(at(host, '/login'));
	await page.goBack();
	await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 2 items/);
});

test('a refusal of a form sent before the script started is gone on the next page', async ({
	page
}) => {
	const cookie = await guestWith('apples');
	await platform.query(
		'update cart_items set quantity = 99 where product_id = $1 and tenant_id = $2',
		[ids.apples, store.tenantId]
	);
	await useCookie(page, cookie);
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.js', async (route) => {
		await held;
		// A script of the page that was left is no longer wanted.
		await route.continue().catch(() => {});
	});
	await page.goto(at(host, '/cart'), { waitUntil: 'commit' });
	await button(page, 'Add one more Apples').click();
	const refusal = page.getByRole('alert').filter({ hasText: 'at most 99' });
	await expect(refusal).toBeVisible();
	release();
	await ready(page, true);
	await expect(refusal).toBeVisible();
	await page.getByRole('contentinfo').getByRole('link').first().click();
	await expect(heading(page, 'Your cart')).toHaveCount(0);
	await expect(refusal).toHaveCount(0);
});

test('at 360 px a large line total leaves the name its room', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 800 });
	const cookie = await guestWith('apples');
	await platform.query(
		'update cart_items set quantity = 99 where product_id = $1 and tenant_id = $2',
		[ids.apples, store.tenantId]
	);
	await useCookie(page, cookie);
	await page.goto(at(host, '/cart'));
	const line = lines(page).first();
	const total = (await line.getByText('1,980.00 SEK').filter({ visible: true }).boundingBox())!;
	const quantity = (await quantityOf(line, 'Apples').boundingBox())!;
	const name = (await link(line, 'Apples').boundingBox())!;
	expect(total.y).toBeGreaterThan(name.y + name.height);
	expect(Math.abs(total.y + total.height / 2 - (quantity.y + quantity.height / 2))).toBeLessThan(4);
	await noSidewaysScroll(page);
});

test('the cart page and its data are not kept or indexed', async () => {
	for (const path of ['/cart', '/cart/data']) {
		const reply = await request(host, path);
		expect([path, reply.headers['cache-control'], reply.headers['x-robots-tag']]).toEqual([
			path,
			'no-store',
			'noindex'
		]);
	}
});

test('signing in adds the guest cart, and signing out leaves it with the account', async ({
	page
}) => {
	const email = await account();
	const signIn = async () => {
		await page.goto(at(host, '/login'));
		await page.getByRole('textbox', { name: 'Email' }).fill(email);
		await page.getByLabel('Password', { exact: true }).fill(password);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await expect(headerCart(page)).toBeVisible();
	};
	const signOut = async () => {
		await button(page, 'Account').click();
		await button(page, 'Sign out').click();
		await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 0 items/);
	};
	const add = async (slug: string, name: string) => {
		await page.goto(at(host, `/p/${slug}`));
		await ready(page, true);
		await button(page, `Add ${name} to cart`).click();
		await expect(quantityOf(page, name).first()).toBeVisible();
	};

	await signIn();
	await add('plums', 'Plums');
	await signOut();
	await add('figs', 'Figs');
	await signIn();
	await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 2 items/);
	expect((await page.context().cookies()).map((c) => c.name)).toEqual(['session']);
	await signOut();
	await signIn();
	await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 2 items/);
});

test('an unavailable product is marked and not counted, and a new price shows', async ({
	page
}) => {
	const cookie = await guestWith('apples', 'plums');
	await useCookie(page, cookie);
	await platform.query('update branch_products set is_available = false where product_id = $1', [
		ids.plums
	]);
	await platform.query('update branch_products set price_ore = 3000 where product_id = $1', [
		ids.apples
	]);
	try {
		await page.goto(at(host, '/cart'));
		const summary = page.getByRole('region', { name: 'Order summary' });
		await expect(summary).toContainText(
			'Remove the products that are not available before checkout.'
		);
		await expect(summary.getByRole('definition').first()).toContainText('30');
		const gone = lines(page).filter({ hasText: 'Plums' });
		await expect(gone).toContainText('Not available any more');
		await expect(quantityOf(gone, 'Plums')).toHaveCount(0);
		const reply = await form('/cart/data', { change: 'add', product: ids.plums }, { cookie });
		expect(reply.status).toBe(303);
		expect(reply.headers['set-cookie']?.join()).toContain('cart_note=unavailable');
		await ready(page, true);
		await button(page, 'Remove Plums').click();
		await expect(lines(page)).toHaveCount(1);
		await expect(summary).not.toContainText('not available');
	} finally {
		await platform.query('update branch_products set is_available = true where product_id = $1', [
			ids.plums
		]);
		await platform.query('update branch_products set price_ore = 2000 where product_id = $1', [
			ids.apples
		]);
	}
});

test('a cart cookie of one store is nothing in another', async () => {
	const cookie = await guestWith('apples');
	const theirs = `${other.slug}.localhost`;
	const before = await carts();
	const shown = await request(theirs, '/cart/data', { headers: { cookie } });
	expect((JSON.parse(shown.body) as { cart: { lines: unknown[] } }).cart.lines).toEqual([]);
	const changes: Record<string, string>[] = [
		{ change: 'remove', product: ids.apples },
		{ change: 'clear' },
		{ change: 'add', product: ids.apples }
	];
	for (const values of changes) {
		await form('/cart/data', values, { cookie }, theirs);
	}
	expect(await carts()).toEqual(before);
	const own = await request(host, '/cart/data', { headers: { cookie } });
	expect((JSON.parse(own.body) as { cart: { lines: unknown[] } }).cart.lines).toHaveLength(1);
});

test('a change that makes no sense, or from another site, is refused', async () => {
	const wrong: Record<string, string>[] = [
		{ change: 'double', product: ids.apples },
		{ change: 'add', product: 'nothing' },
		{ change: 'add' }
	];
	for (const values of wrong) {
		expect((await form('/cart/data', values)).status).toBe(400);
	}
	const values = { change: 'add', product: ids.apples };
	const foreign = await form('/cart/data', values, { origin: 'http://evil.example' });
	expect(foreign.status).toBe(403);
	// The page it comes back to is always on this site.
	const reply = await form('/cart/data', { ...values, back: '//evil.example' });
	expect(reply.headers.location).not.toContain('evil');
});

test('a store with no delivery fee never asks for more', async ({ page }) => {
	const free = await shop('cart-free');
	const added = await addProduct(platform, free, {
		slug: 'kiwi',
		name: 'Kiwi',
		categoryId: free.categoryId
	});
	const to = `${free.slug}.localhost`;
	const reply = await form('/cart/data', { change: 'add', product: added.productId }, {}, to);
	const cookie = reply.headers['set-cookie']!.find((c) => c.startsWith('cart='))!.split(';')[0];
	await page
		.context()
		.addCookies([{ name: 'cart', value: cookie.split('=')[1], url: at(to, '/') }]);

	// With a saved limit and without one.
	for (const limit of [50000, null]) {
		await platform.query(
			'update branches set delivery_fee_ore = 0, free_delivery_from_ore = $2 where id = $1',
			[free.branchId, limit]
		);
		for (const path of ['/', '/cart', '/checkout']) {
			await page.goto(at(to, path));
			await expect(page.getByText(/more for free delivery|Free delivery from/)).toHaveCount(0);
		}
		await page.goto(at(to, '/'));
		await expect(page.getByRole('banner').getByText('Free delivery')).toBeVisible();
		await expect(page.getByRole('contentinfo').getByText('Free delivery')).toBeVisible();
		await page.goto(at(to, '/cart'));
		await expect(page.getByRole('main').getByText('You have free delivery')).toBeVisible();
	}
});
