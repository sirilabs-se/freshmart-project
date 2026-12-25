// The checkout, the confirmation and the order's private link, against the built app (PAY-1,
// ORD-1 to ORD-4, ORD-6).
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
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
	await platform.query(
		`update tenant_settings set default_locale = 'en', legal_name = 'Shop AB',
		org_number = '556000-0000', contact_email = 'hello@shop.example' where tenant_id = $1`,
		[made.tenantId]
	);
	await platform.query(
		`update branches set delivery_fee_ore = 4900, free_delivery_from_ore = 50000,
		delivery_text = 'We deliver on weekdays.' where id = $1`,
		[made.branchId]
	);
	await platform.query(
		`update delivery_areas set postcode_prefix = '12' where tenant_id = $1 and branch_id = $2`,
		[made.tenantId, made.branchId]
	);
	return made;
}

test.beforeAll(async () => {
	platform = platformPool();
	store = await shop('checkout');
	other = await shop('checkout-other');
	host = `${store.slug}.localhost`;
	const fruit = await addCategory(platform, store, { slug: 'fruit', name: 'Fruit' });
	for (const [slug, name] of [
		['apples', 'Apples'],
		['pears', 'Pears'],
		['plums', 'Plums'],
		['long', 'Extraordinarilylongproductnamewithoutanyspacesatallforsmallscreens']
	]) {
		ids[slug] = (await addProduct(platform, store, { slug, name, categoryId: fruit })).productId;
	}
	await platform.query(
		`insert into promo_codes (tenant_id, code, percent) values ($1, 'TENOFF', 10)`,
		[store.tenantId]
	);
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

const phoneNumber = () => `070${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
const emailAddress = () => `${randomUUID()}@example.com`;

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

const useCookie = (page: Page, cookie: string) => {
	const [name, value] = cookie.split('=');
	return page.context().addCookies([{ name, value, url: at(host, '/') }]);
};

const unescape = (text: string) => text.replaceAll('&quot;', '"').replaceAll('&amp;', '&');

/** What the checkout page of this cart sends, filled in. */
async function filledForm(cookie: string, values: Record<string, string> = {}) {
	const page = await request(host, '/checkout', { headers: { cookie } });
	const hidden = (name: string) =>
		unescape(new RegExp(`name="${name}" value="([^"]*)"`).exec(page.body)![1]);
	return {
		key: hidden('key'),
		seen: hidden('seen'),
		name: 'Test Testsson',
		email: emailAddress(),
		phone: phoneNumber(),
		street: 'Testgatan 1',
		details: '',
		postcode: '123 45',
		city: 'Stad',
		note: '',
		...values
	};
}

/** An order over plain HTTP: the address of its private link. */
async function orderOverHttp(values: Record<string, string> = {}) {
	const cookie = await guestWith('apples');
	const reply = await form('/checkout?/order', await filledForm(cookie, values), { cookie });
	expect(reply.status).toBe(303);
	return reply.headers.location!.split('?')[0];
}

async function orders(email: string) {
	const { rows } = await platform.query<{ number: string; total_ore: number; street: string }>(
		'select number, total_ore, street from orders where tenant_id = $1 and email = $2',
		[store.tenantId, email]
	);
	return rows;
}

async function mails(email: string) {
	const { rows } = await platform.query(
		`select 1 from notifications where tenant_id = $1 and recipient = $2
		and template = 'order-placed'`,
		[store.tenantId, email]
	);
	return rows.length;
}

const sellPears = (priceOre: number, isAvailable = true) =>
	platform.query(
		'update branch_products set price_ore = $3, is_available = $4 where tenant_id = $1 and product_id = $2',
		[store.tenantId, ids.pears, priceOre, isAvailable]
	);

const heading = (page: Page, name: string | RegExp) =>
	page.getByRole('heading', { level: 1, name });
const orderButton = (page: Page) =>
	page.getByRole('button', { name: 'Order and pay on delivery', exact: true });
const thanks = (page: Page) => heading(page, 'Thank you, your order is placed');
const headerCart = (page: Page) => page.getByRole('banner').getByRole('link', { name: /^Cart, / });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
/** The message about the order as a whole. */
const problem = (page: Page) => page.getByRole('main').getByRole('alert');

const typed = () => ({
	'Street and number': 'Testgatan 1',
	Postcode: '123 45',
	City: 'Stad',
	'Full name': 'Test Testsson',
	Email: emailAddress(),
	Phone: phoneNumber()
});

async function fill(page: Page, values: Record<string, string>) {
	for (const [label, value] of Object.entries(values)) await field(page, label).fill(value);
}

async function expectKept(page: Page, values: Record<string, string>) {
	for (const [label, value] of Object.entries(values)) {
		await expect(field(page, label)).toHaveValue(value);
	}
}

async function openCheckout(page: Page, javaScriptEnabled = true) {
	await page.goto(at(host, '/checkout'));
	await ready(page, javaScriptEnabled);
}

async function noSidewaysScroll(page: Page) {
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
		test.use({ javaScriptEnabled });

		test('a guest orders from the cart and opens the order', async ({ page }) => {
			await useCookie(page, await guestWith('apples'));
			await page.goto(at(host, '/cart'));
			await ready(page, javaScriptEnabled);
			await page.getByRole('link', { name: 'Go to checkout' }).click();
			await expect(heading(page, 'Checkout')).toBeVisible();
			await expect(page.getByText('We deliver on weekdays.').first()).toBeVisible();

			const values = typed();
			await fill(page, { ...values, Postcode: '999 99' });
			await field(page, 'Note to the driver (optional)').fill('Ring the bell.');
			const check = page.getByRole('button', { name: 'Check', exact: true });
			if (javaScriptEnabled) await expect(check).toHaveCount(0);
			else await check.click();
			await expect(page.getByText('We do not deliver to 999 99 yet').first()).toBeVisible();
			await expect(orderButton(page)).toBeDisabled();
			await expectKept(page, { ...values, Postcode: '999 99' });

			await field(page, 'Postcode').fill('123 45');
			if (!javaScriptEnabled) await check.click();
			await expect(orderButton(page)).toBeEnabled();
			await expect(page.getByText(/^You pay 69\.00.SEK when the order arrives\.$/)).toBeVisible();
			await orderButton(page).click();

			await expect(thanks(page)).toBeVisible();
			await expect(page.getByText('Ring the bell.')).toBeVisible();
			await expect(page.getByText('of which VAT')).toHaveCount(2);
			await expect(headerCart(page)).toHaveAccessibleName(/^Cart, 0 items, /);
			expect(await orders(values.Email)).toMatchObject([{ total_ore: 6900 }]);
			expect(await mails(values.Email)).toBe(1);

			await page.getByRole('link', { name: 'Follow your order' }).click();
			await expect(heading(page, /^Order /)).toBeVisible();
			await expect(page.getByRole('listitem').filter({ hasText: 'Order placed' })).toHaveAttribute(
				'aria-current',
				'step'
			);
			await expect(page.getByText('Pay on delivery')).toBeVisible();
		});

		test('every field that is wrong says so, and keeps what was typed', async ({ page }) => {
			await useCookie(page, await guestWith('apples'));
			await openCheckout(page, javaScriptEnabled);
			const values = { ...typed(), Phone: '12', City: '' };
			await fill(page, values);
			await orderButton(page).click();

			await expect(field(page, 'Phone')).toHaveAccessibleDescription(/Swedish phone number/);
			await expect(field(page, 'City')).toHaveAttribute('aria-invalid', 'true');
			if (javaScriptEnabled) await expect(field(page, 'City')).toBeFocused();
			await expectKept(page, values);
			expect(await orders(values.Email)).toEqual([]);
		});

		test('a product that ran out is named and can be removed there', async ({ page }) => {
			await useCookie(page, await guestWith('apples', 'pears'));
			await openCheckout(page, javaScriptEnabled);
			const values = typed();
			await fill(page, values);
			await sellPears(2000, false);
			try {
				await orderButton(page).click();
				await expect(problem(page).first()).toContainText('run out');
				await expect(problem(page).first()).toContainText('Pears');
				await expectKept(page, values);

				await page.getByRole('button', { name: 'Remove Pears', exact: true }).click();
				await expect(problem(page).filter({ hasText: 'run out' })).toHaveCount(0);
				await expectKept(page, values);
				await orderButton(page).click();
				await expect(thanks(page)).toBeVisible();
			} finally {
				await sellPears(2000);
			}
			expect(await orders(values.Email)).toHaveLength(1);
		});
	});
}

test.describe('a changed price', () => {
	test.afterEach(async () => {
		await sellPears(2000);
	});

	test('is listed and must be confirmed again', async ({ page }) => {
		await useCookie(page, await guestWith('pears'));
		await openCheckout(page);
		const values = typed();
		await fill(page, values);
		await sellPears(2500);
		await orderButton(page).click();

		await expect(problem(page)).toContainText(/Pears: the price was 20\.00.SEK, now 25\.00.SEK/);
		await expect(problem(page)).toBeFocused();
		await expectKept(page, values);
		expect(await orders(values.Email)).toEqual([]);

		await orderButton(page).click();
		await expect(thanks(page)).toBeVisible();
		expect(await orders(values.Email)).toMatchObject([{ total_ore: 7400 }]);
	});

	test.describe('also when it changed while another field was wrong', () => {
		// Without JavaScript the wrong field reaches the server.
		test.use({ javaScriptEnabled: false });

		test('it is listed with the field', async ({ page }) => {
			await useCookie(page, await guestWith('pears'));
			await openCheckout(page, false);
			const values = { ...typed(), Phone: '12' };
			await fill(page, values);
			await sellPears(2500);
			await orderButton(page).click();

			await expect(problem(page)).toContainText(/Pears: the price was 20\.00.SEK, now 25\.00.SEK/);
			await expect(field(page, 'Phone')).toHaveAttribute('aria-invalid', 'true');
			await field(page, 'Phone').fill(phoneNumber());
			expect(await orders(values.Email)).toEqual([]);
			await orderButton(page).click();
			await expect(thanks(page)).toBeVisible();
		});
	});
});

test('a promo code that stopped working says so, and the order leaves it out', async ({ page }) => {
	const cookie = await guestWith('apples');
	await form('/cart/data', { change: 'code', code: 'TENOFF' }, { cookie });
	await useCookie(page, cookie);
	await openCheckout(page);
	const values = typed();
	await fill(page, values);
	const turn = (on: boolean) =>
		platform.query(`update promo_codes set is_active = $2 where tenant_id = $1`, [
			store.tenantId,
			on
		]);
	await turn(false);
	try {
		await orderButton(page).click();
		await expect(problem(page)).toContainText(/Discount: was 2\.00.SEK, now 0\.00.SEK/);
		await expect(page.getByText(/^TENOFF: /)).toBeVisible();
		await expectKept(page, values);
		await orderButton(page).click();
		await expect(thanks(page)).toBeVisible();
	} finally {
		await turn(true);
	}
	expect(await orders(values.Email)).toMatchObject([{ total_ore: 6900 }]);
});

test('too many orders say when to try again', async ({ page }) => {
	const phone = phoneNumber();
	for (let i = 0; i < 5; i++) await orderOverHttp({ phone });
	await useCookie(page, await guestWith('apples'));
	await openCheckout(page);
	const values = { ...typed(), Phone: phone };
	await fill(page, values);
	await orderButton(page).click();
	await expect(problem(page)).toContainText(/Too many orders\. Try again after \d\d:\d\d\./);
	await expectKept(page, values);
});

test('pressing twice, or sending the form again, gives one order and one email', async ({
	page
}) => {
	const cookie = await guestWith('apples');
	const values = await filledForm(cookie);
	const replies = await Promise.all([
		form('/checkout?/order', values, { cookie }),
		form('/checkout?/order', values, { cookie })
	]);
	replies.push(await form('/checkout?/order', values, { cookie }));
	expect(new Set(replies.map((reply) => reply.headers.location)).size).toBe(1);
	expect(await orders(values.email)).toHaveLength(1);
	expect(await mails(values.email)).toBe(1);

	await useCookie(page, await guestWith('apples'));
	await openCheckout(page);
	const typedValues = typed();
	await fill(page, typedValues);
	await orderButton(page).dblclick();
	await expect(thanks(page)).toBeVisible();
	expect(await orders(typedValues.Email)).toHaveLength(1);
	expect(await mails(typedValues.Email)).toBe(1);
});

test('another tab shows the empty cart after ordering', async ({ page, context }) => {
	await useCookie(page, await guestWith('apples'));
	const tab = await context.newPage();
	await tab.goto(at(host, '/c/fruit'));
	await ready(tab);
	await expect(headerCart(tab)).toHaveAccessibleName(/^Cart, 1 item, /);

	await openCheckout(page);
	await fill(page, typed());
	await orderButton(page).click();
	await expect(thanks(page)).toBeVisible();
	await expect(headerCart(tab)).toHaveAccessibleName(/^Cart, 0 items, /);
});

/** The requests that send the checkout's form to one action. */
const sending = (action: string) => (url: URL) =>
	url.pathname === '/checkout' && url.search === `?/${action}`;

const noAnswer =
	'We could not reach the store. Press the button again; you will not get two orders.';

test('an order that never arrives keeps the page, and pressing again orders', async ({ page }) => {
	await useCookie(page, await guestWith('apples'));
	await openCheckout(page);
	const values = typed();
	await fill(page, values);
	const key = await page.locator('input[name="key"]').inputValue();
	await page.route(sending('order'), (route) => route.abort(), { times: 1 });
	await orderButton(page).click();

	await expect(problem(page)).toHaveText(noAnswer);
	await expect(problem(page)).toBeFocused();
	await expectKept(page, values);
	await expect(page.locator('input[name="key"]')).toHaveValue(key);
	expect(await orders(values.Email)).toEqual([]);

	await orderButton(page).click();
	await expect(thanks(page)).toBeVisible();
	expect(await orders(values.Email)).toHaveLength(1);
});

test('an order whose answer is lost is not made twice by pressing again', async ({ page }) => {
	await useCookie(page, await guestWith('apples'));
	await openCheckout(page);
	const values = typed();
	await fill(page, values);
	await page.route(
		sending('order'),
		async (route) => {
			// Sent from here, because the route's own fetch does not resolve the store's hostname.
			const reply = await request(host, '/checkout?/order', {
				method: 'POST',
				headers: await route.request().allHeaders(),
				body: route.request().postData()!
			});
			expect(reply.status).toBe(200);
			await route.abort();
		},
		{ times: 1 }
	);
	await orderButton(page).click();

	await expect(problem(page)).toHaveText(noAnswer);
	await expectKept(page, values);
	expect(await orders(values.Email)).toHaveLength(1);

	await orderButton(page).click();
	await expect(thanks(page)).toBeVisible();
	expect(await orders(values.Email)).toHaveLength(1);
	expect(await mails(values.Email)).toBe(1);
});

test('a removal that the server fails keeps the page and what was typed', async ({ page }) => {
	await useCookie(page, await guestWith('apples', 'pears'));
	await sellPears(2000, false);
	try {
		await openCheckout(page);
		const values = typed();
		await fill(page, values);
		await page.route(sending('remove'), (route) => route.fulfill({ status: 500, body: 'x' }), {
			times: 1
		});
		const remove = page.getByRole('button', { name: 'Remove Pears', exact: true });
		await remove.click();

		const said = problem(page).filter({ hasText: 'could not reach' });
		await expect(said).toHaveText('We could not reach the store. Press "Remove" again.');
		await expect(said).toBeFocused();
		await expectKept(page, values);

		await remove.click();
		await expect(remove).toHaveCount(0);
		await expectKept(page, values);
	} finally {
		await sellPears(2000);
	}
});

test('links to the terms and the privacy policy only when the store has them', async ({ page }) => {
	const pages = (sql: string) => platform.query(sql, [store.tenantId]);
	const link = (name: string) => page.getByRole('main').getByRole('link', { name, exact: true });
	await useCookie(page, await guestWith('apples'));
	await pages('delete from content_pages where tenant_id = $1');
	await openCheckout(page);
	await expect(orderButton(page)).toBeVisible();
	await expect(page.getByText('By placing your order')).toHaveCount(0);
	await expect(link('terms')).toHaveCount(0);
	await expect(link('privacy policy')).toHaveCount(0);

	await pages(
		`insert into content_pages (tenant_id, slug, locale, body)
		values ($1, 'terms', 'en', 'Terms')`
	);
	await page.reload();
	await expect(link('terms')).toBeVisible();
	await expect(link('privacy policy')).toHaveCount(0);
});

test('refuses what the page cannot have shown', async () => {
	const cookie = await guestWith('apples');
	const values = await filledForm(cookie);
	const item = { productId: ids.apples, quantity: 1, unitPriceOre: 2000 };
	const many = { items: Array(101).fill(item), discountOre: 0, deliveryOre: 0, totalOre: 0 };
	for (const seen of [JSON.stringify(many), 'not json', '{}']) {
		const reply = await form('/checkout?/order', { ...values, seen }, { cookie });
		expect(reply.status).toBe(400);
	}
	expect(await orders(values.email)).toEqual([]);
});

test('by keyboard', async ({ page }) => {
	await useCookie(page, await guestWith('apples'));
	await openCheckout(page);
	const values = typed();
	await field(page, 'Street and number').focus();
	await page.keyboard.type(values['Street and number']);
	for (const label of ['Floor or door code (optional)', 'Postcode', 'City'] as const) {
		await page.keyboard.press('Tab');
		await expect(field(page, label)).toBeFocused();
		await page.keyboard.type(label === 'Floor or door code (optional)' ? '12' : values[label]);
	}
	for (const label of ['Full name', 'Email', 'Phone'] as const) {
		// The first of them comes after the link to sign in.
		if (label === 'Full name') await page.keyboard.press('Tab');
		await page.keyboard.press('Tab');
		await expect(field(page, label)).toBeFocused();
		await page.keyboard.type(values[label]);
	}
	// Enter orders, as the button does.
	await page.keyboard.press('Enter');
	await expect(thanks(page)).toBeVisible();
});

test('a signed-in customer orders to a saved address', async ({ page }) => {
	const email = emailAddress();
	await form('/register', { email, password, confirmPassword: password, terms: 'yes' });
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1 and tenant_id = $2`,
		[email, store.tenantId]
	);
	const token = new URL(rows[0].link).searchParams.get('token')!;
	await form(`/verify-email?/confirm&token=${token}`, { token, password });
	await platform.query(
		`update accounts set first_name = 'Ada', last_name = 'Test', phone = '+46701740605'
		where tenant_id = $1 and email = $2`,
		[store.tenantId, email]
	);
	await platform.query(
		`insert into addresses (tenant_id, account_id, label, street, postcode, city, is_default)
		select tenant_id, id, label, street, '12345', 'Stad', label = 'Home' from accounts,
		(values ('Home', 'Homestreet 1'), ('Work', 'Workstreet 2')) as a(label, street)
		where tenant_id = $1 and email = $2`,
		[store.tenantId, email]
	);

	// From the checkout to sign in, and back.
	await useCookie(page, await guestWith('apples'));
	await openCheckout(page);
	await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
	await expect(heading(page, 'Sign in')).toBeVisible();
	await page.getByRole('textbox', { name: 'Email address' }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(heading(page, 'Checkout')).toBeVisible();
	await ready(page);

	await expectKept(page, {
		'Full name': 'Ada Test',
		Email: email,
		Phone: '+46701740605',
		'Street and number': 'Homestreet 1'
	});
	await page.getByRole('combobox', { name: 'Saved addresses' }).selectOption({
		label: 'Work: Workstreet 2'
	});
	await expect(field(page, 'Street and number')).toHaveValue('Workstreet 2');
	await orderButton(page).click();
	await expect(thanks(page)).toBeVisible();
	expect(await orders(email)).toMatchObject([{ street: 'Workstreet 2' }]);
});

/** A confirmed customer with no address, signed in, at the checkout with apples in the cart. */
async function customerAtCheckout(page: Page, javaScriptEnabled: boolean) {
	const email = emailAddress();
	await form('/register', { email, password, confirmPassword: password, terms: 'yes' });
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1 and tenant_id = $2`,
		[email, store.tenantId]
	);
	const token = new URL(rows[0].link).searchParams.get('token')!;
	await form(`/verify-email?/confirm&token=${token}`, { token, password });
	await platform.query(
		`update accounts set first_name = 'Ada', last_name = 'Test', phone = $3
		where tenant_id = $1 and email = $2`,
		// A number of their own: each may order only a few times in an hour.
		[store.tenantId, email, phoneNumber()]
	);
	await useCookie(page, await guestWith('apples'));
	await openCheckout(page, javaScriptEnabled);
	await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
	await expect(heading(page, 'Sign in')).toBeVisible();
	await page.getByRole('textbox', { name: 'Email address' }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(heading(page, 'Checkout')).toBeVisible();
	await ready(page, javaScriptEnabled);
	return email;
}

const saveBox = (page: Page) =>
	page.getByRole('checkbox', { name: 'Save this address to my account' });
const nameField = (page: Page) => page.getByRole('textbox', { name: 'Name', exact: true });
const address = { 'Street and number': 'Newstreet 3', Postcode: '123 45', City: 'Stad' };

async function addressesOf(email: string) {
	const { rows } = await platform.query<{ label: string; is_default: boolean }>(
		`select label, is_default from addresses join accounts on accounts.id = account_id
		where accounts.tenant_id = $1 and email = $2 order by addresses.id`,
		[store.tenantId, email]
	);
	return rows;
}

/** Apples in the signed-in customer's cart, and the checkout again. */
async function checkoutAgain(page: Page, javaScriptEnabled: boolean) {
	const cookie = (await page.context().cookies())
		.map(({ name, value }) => `${name}=${value}`)
		.join('; ');
	await form('/cart/data', { change: 'add', product: ids.apples }, { cookie });
	await openCheckout(page, javaScriptEnabled);
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`saving the address ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
		test.use({ javaScriptEnabled });

		test('asks for a name, keeps the address and fills it in next time', async ({ page }) => {
			const email = await customerAtCheckout(page, javaScriptEnabled);
			await fill(page, address);
			await expect(saveBox(page)).not.toBeChecked();
			await expect(nameField(page)).toBeHidden();
			await saveBox(page).check();
			await expect(nameField(page)).toBeVisible();

			await orderButton(page).click();
			await expect(page.getByText('Give the address a name')).toBeVisible();
			await expect(saveBox(page)).toBeChecked();
			expect(await orders(email)).toEqual([]);
			expect(await addressesOf(email)).toEqual([]);

			await nameField(page).fill('Home');
			await orderButton(page).click();
			await expect(thanks(page)).toBeVisible();
			expect(await addressesOf(email)).toEqual([{ label: 'Home', is_default: true }]);

			await checkoutAgain(page, javaScriptEnabled);
			// As it is stored: the postcode without its space.
			await expectKept(page, { ...address, Postcode: '12345' });
			// Saved already. Without JavaScript the page cannot follow what is typed.
			await expect(saveBox(page)).toBeVisible({ visible: !javaScriptEnabled });

			// Another one is added, and the default stays.
			await field(page, 'Street and number').fill('Otherstreet 4');
			await saveBox(page).check();
			await nameField(page).fill('Work');
			await orderButton(page).click();
			await expect(thanks(page)).toBeVisible();
			expect(await addressesOf(email)).toEqual([
				{ label: 'Home', is_default: true },
				{ label: 'Work', is_default: false }
			]);
		});
	});
}

test('a ticked box that is hidden again does not stop the order', async ({ page }) => {
	const email = await customerAtCheckout(page, true);
	await platform.query(
		`insert into addresses (tenant_id, account_id, label, street, postcode, city, is_default)
		select tenant_id, id, 'Home', 'Homestreet 1', '12345', 'Stad', true from accounts
		where tenant_id = $1 and email = $2`,
		[store.tenantId, email]
	);
	await page.reload();
	await ready(page);
	await expect(saveBox(page)).toBeHidden();
	await field(page, 'Street and number').fill('Newstreet 3');
	await saveBox(page).check();
	await page.getByRole('combobox', { name: 'Saved addresses' }).selectOption({
		label: 'Home: Homestreet 1'
	});
	await expect(saveBox(page)).toBeHidden();
	await orderButton(page).click();
	await expect(thanks(page)).toBeVisible();
	expect(await addressesOf(email)).toHaveLength(1);
});

test('a guest is not asked to save the address', async ({ page }) => {
	await useCookie(page, await guestWith('apples'));
	await openCheckout(page);
	await expect(saveBox(page)).toBeHidden();
});

test('a cart with a product that ran out has no way to the checkout, and an empty one says so', async ({
	page
}) => {
	await useCookie(page, await guestWith('pears'));
	await sellPears(2000, false);
	try {
		await page.goto(at(host, '/cart'));
		await expect(page.getByRole('button', { name: 'Go to checkout' })).toBeDisabled();
		await expect(page.getByText('Remove the products that are not available')).toBeVisible();
	} finally {
		await sellPears(2000);
	}
	await page.context().clearCookies();
	await openCheckout(page);
	await expect(page.getByRole('main').getByText('Your cart is empty')).toBeVisible();
	await expect(orderButton(page)).toHaveCount(0);
});

test.describe("the order's private link", () => {
	const headers = (reply: { headers: Record<string, unknown> }) => ({
		cache: reply.headers['cache-control'],
		robots: reply.headers['x-robots-tag'],
		referrer: reply.headers['referrer-policy']
	});
	const hidden = { cache: 'no-store', robots: 'noindex', referrer: 'strict-origin' };

	test('gives nothing for a wrong link, an old one or one of another store', async ({ page }) => {
		const path = await orderOverHttp({ name: 'Very Private' });
		const good = await request(host, path);
		expect(good.status).toBe(200);
		expect(headers(good)).toEqual(hidden);
		expect(good.body).toContain('Very Private');

		const wrong = `/o/${'x'.repeat(43)}`;
		const elsewhere = await request(`${other.slug}.localhost`, path);
		for (const reply of [await request(host, wrong), elsewhere]) {
			expect(reply.status).toBe(404);
			expect(headers(reply)).toEqual(hidden);
			expect(reply.body).not.toContain('Very Private');
		}

		await platform.query(
			`update orders set placed_at = now() - interval '91 days'
			where tenant_id = $1 and name = 'Very Private'`,
			[store.tenantId]
		);
		const old = await request(host, path);
		expect(old.status).toBe(404);
		expect(headers(old)).toEqual(hidden);
		expect(old.body).not.toContain('Very Private');

		const shown = [];
		for (const address of [wrong, path]) {
			await page.goto(at(host, address));
			shown.push(await page.getByRole('main').innerText());
		}
		expect(shown[0]).toBe(shown[1]);
	});

	test('shows a paid, a cancelled and a reduced order', async ({ page }) => {
		const name = `Customer ${randomUUID().slice(0, 8)}`;
		const path = await orderOverHttp({ name });
		const change = (set: string) =>
			platform.query(`update orders set ${set} where tenant_id = $1 and name = $2`, [
				store.tenantId,
				name
			]);

		await change(`status = 'delivered', payment_status = 'paid', payment_method = 'card'`);
		await platform.query(
			`update order_items set quantity = 0 where order_id =
			(select id from orders where tenant_id = $1 and name = $2)`,
			[store.tenantId, name]
		);
		await page.goto(at(host, path));
		await expect(page.getByText('Paid by card')).toBeVisible();
		await expect(page.getByText('Some products were out of stock')).toBeVisible();
		await expect(page.locator('s')).toHaveText('1');
		await expect(
			page.getByRole('listitem').filter({ hasText: /Delivered, current step/ })
		).toHaveAttribute('aria-current', 'step');

		// The address of the confirmation shows the order once it has moved on.
		await page.goto(at(host, `${path}?placed=1`));
		await expect(heading(page, /^Order /)).toBeVisible();
		await expect(thanks(page)).toHaveCount(0);

		await change(`status = 'cancelled'`);
		await page.reload();
		await expect(page.getByText('This order was cancelled.')).toBeVisible();
		await expect(page.locator('[aria-current="step"]')).toHaveCount(0);
	});
});

test.describe('in Swedish on a small screen', () => {
	test.use({ viewport: { width: 360, height: 800 } });

	test('the checkout, the confirmation and the order', async ({ page }) => {
		const cookie = await guestWith('long');
		await useCookie(page, cookie);
		await useCookie(page, 'PARAGLIDE_LOCALE=sv');
		await openCheckout(page);
		await expect(heading(page, 'Kassa')).toBeVisible();
		await noSidewaysScroll(page);

		const long = 'Ettmycketlångtnamnutanmellanslagsomintefårplatspåenraddärdetstår';
		await fill(page, {
			'Gata och nummer': long,
			Postnummer: '123 45',
			Ort: long,
			'För- och efternamn': long,
			'E-post': emailAddress(),
			Telefon: phoneNumber()
		});
		await field(page, 'Meddelande till chauffören (valfritt)').fill(long);
		await page.getByRole('button', { name: 'Beställ och betala vid leverans' }).click();
		await expect(heading(page, 'Tack, din beställning är lagd')).toBeVisible();
		await expect(page.getByText('varav moms')).toHaveCount(2);
		await noSidewaysScroll(page);

		await page.getByRole('link', { name: 'Följ din beställning' }).click();
		await expect(heading(page, /^Order /)).toBeVisible();
		await expect(page.getByText('Behandlas')).toBeVisible();
		await noSidewaysScroll(page);
	});
});

for (const [locale, said] of [
	['en', ': order '],
	['sv', ': order ']
] as const) {
	test(`the order's text shows on /dev/messages, once, in ${locale}`, async ({ page }) => {
		const phone = phoneNumber();
		const cookie = await guestWith('apples');
		const values = await filledForm(cookie, { phone });
		const headers = { cookie: `${cookie}; PARAGLIDE_LOCALE=${locale}` };
		// Pressed twice.
		for (let press = 0; press < 2; press++) {
			const reply = await form('/checkout?/order', values, headers);
			expect(reply.status).toBe(303);
		}
		await page.goto(at(host, '/dev/messages'));
		const text = page.getByRole('article').filter({ hasText: `+46${phone.slice(1)}` });
		await expect(text).toHaveCount(1);
		await expect(text).toContainText(said);
		await expect(text).toContainText(locale === 'sv' ? '69,00 kr' : '69.00 SEK');
		await expect(text).toContainText(/\d+ (of|av) 160/);
		await expect(text.getByRole('link')).toHaveAttribute('href', /\/o\/[\w-]{43}$/);
		await expect(text.locator('iframe')).toHaveCount(0);
	});
}

test('the phone field says that the number gets a text', async ({ page }) => {
	await useCookie(page, await guestWith('apples'));
	await page.goto(at(host, '/checkout'));
	await expect(field(page, 'Phone')).toHaveAccessibleDescription(/a text with your confirmation/);
});
