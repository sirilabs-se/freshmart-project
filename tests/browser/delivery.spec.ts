// "Deliver to" in the header: choosing and adding an address from any shop page (ACC-3).
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';
import { ready } from './ready.ts';

const password = 'Abcdef1!';
const longStreet = 'Averyveryveryveryverylongstreetnamewithoutanyspacesatallgatan 123';

let platform: pg.Pool;
let store: TestStore;
let host: string;
let apples: string;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'delivery');
	host = `${store.slug}.localhost`;
	// Before any request: the app keeps what it knows of a store for a while.
	await platform.query("update tenants set name = 'FreshMart' where id = $1", [store.tenantId]);
	await platform.query("update tenant_settings set default_locale = 'en' where tenant_id = $1", [
		store.tenantId
	]);
	await platform.query("update delivery_areas set postcode_prefix = '12' where tenant_id = $1", [
		store.tenantId
	]);
	const fruit = await addCategory(platform, store, { slug: 'fruit', name: 'Fruit' });
	apples = (
		await addProduct(platform, store, { slug: 'apples', name: 'Apples', categoryId: fruit })
	).productId;
});
test.afterAll(async () => {
	await platform.end();
});

let ip: string;
test.beforeEach(async ({ page }) => {
	ip = randomUUID();
	await page.setExtraHTTPHeaders({ 'x-forwarded-proto': 'http', 'x-forwarded-for': ip });
});

const form = (path: string, values: Record<string, string>, headers: Record<string, string> = {}) =>
	request(host, path, {
		method: 'POST',
		headers: {
			origin: at(host, ''),
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'text/html',
			'x-forwarded-for': ip,
			...headers
		},
		body: new URLSearchParams(values).toString()
	});

type Address = [label: string, street: string, postcode?: string];

/** A confirmed account with these addresses, the first the default, signed in on this page. */
async function signedIn(page: Page, ...addresses: Address[]) {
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
	for (const [i, [label, street, postcode = '12345']] of addresses.entries()) {
		await platform.query(
			`insert into addresses (tenant_id, account_id, label, street, postcode, city, is_default)
			select tenant_id, id, $3, $4, $5, 'Stad', $6 from accounts
			where tenant_id = $1 and email = $2`,
			[store.tenantId, email, label, street, postcode, i === 0]
		);
	}
	return { email, cookie };
}

async function stored(email: string) {
	const { rows } = await platform.query<{ street: string; is_default: boolean }>(
		`select street, is_default from addresses a join accounts c on c.id = a.account_id
		where c.tenant_id = $1 and c.email = $2 order by a.id`,
		[store.tenantId, email]
	);
	return rows;
}
const defaultStreet = async (email: string) =>
	(await stored(email)).find((address) => address.is_default)?.street;

const button = (page: Page) =>
	page.getByRole('banner').getByRole('link', { name: /^(Deliver to |Add an address)/ });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Where should we deliver?' });
const field = (page: Page, name: string) =>
	dialog(page).getByRole('textbox', { name, exact: true });
const inDialog = (page: Page, name: string) =>
	dialog(page).getByRole('button', { name, exact: true });
const said = (page: Page) => dialog(page).getByRole('alert');

async function open(page: Page, path = '/c/fruit') {
	await page.goto(at(host, path));
	await ready(page);
	await button(page).click();
	await expect(dialog(page)).toBeVisible();
}

const newAddress = { Name: 'Cabin', 'Street and number': 'Cabin road 3', City: 'Stad' };

async function fill(page: Page, postcode = '123 45') {
	for (const [label, value] of Object.entries(newAddress)) await field(page, label).fill(value);
	await field(page, 'Postcode').fill(postcode);
}

async function expectKept(page: Page, postcode = '123 45') {
	for (const [label, value] of Object.entries(newAddress)) {
		await expect(field(page, label)).toHaveValue(value);
	}
	await expect(field(page, 'Postcode')).toHaveValue(postcode);
}

async function tabTo(page: Page, name: string | RegExp, role: 'link' | 'button' = 'link') {
	const target = page.getByRole(role, { name });
	for (let i = 0; i < 40; i++) {
		if (await target.evaluate((element) => element === document.activeElement).catch(() => false))
			return;
		await page.keyboard.press('Tab');
	}
	await expect(target).toBeFocused();
}

test('choose another address, by keyboard, with the focus back on the button', async ({ page }) => {
	const { email } = await signedIn(page, ['Home', 'Homestreet 1'], ['Work', 'Workstreet 2']);
	await page.goto(at(host, '/c/fruit'));
	await ready(page);
	await expect(button(page)).toHaveAccessibleName(/Homestreet 1$/);
	await tabTo(page, /^Deliver to /);
	await page.keyboard.press('Enter');
	await expect(dialog(page).getByRole('radio', { name: /^Home/ })).toBeFocused();
	await expect(dialog(page).getByRole('radio', { name: /^Home/ })).toBeChecked();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');

	await expect(dialog(page)).toBeHidden();
	await expect(
		page.getByText('Delivering to Workstreet 2').filter({ visible: true }).first()
	).toBeVisible();
	await expect(button(page)).toHaveAccessibleName(/Workstreet 2$/);
	await expect(button(page)).toBeFocused();
	expect(await defaultStreet(email)).toBe('Workstreet 2');
	expect(page.url()).toBe(at(host, '/c/fruit'));
});

test('add the first address', async ({ page }) => {
	const { email } = await signedIn(page);
	await open(page);
	await expect(field(page, 'Name')).toBeFocused();
	await expect(inDialog(page, 'Back to saved addresses')).toHaveCount(0);
	await fill(page);
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toBeHidden();
	await expect(button(page)).toHaveAccessibleName(/Cabin road 3$/);
	await expect(button(page)).toBeFocused();
	expect(await stored(email)).toEqual([{ street: 'Cabin road 3', is_default: true }]);
});

test.describe('at 360 px, from the menu', () => {
	test.use({ viewport: { width: 360, height: 800 } });

	for (const addresses of [[], [['Home', longStreet] as Address]]) {
		test(`${addresses.length ? 'choose' : 'add'} an address`, async ({ page }) => {
			const { email } = await signedIn(page, ...addresses);
			await page.goto(at(host, '/c/fruit'));
			await ready(page);
			const menu = page.getByRole('banner').getByRole('button', { name: 'Open menu' });
			await menu.focus();
			await page.keyboard.press('Enter');
			const link = page
				.getByRole('dialog', { name: 'Menu' })
				.getByRole('link', { name: /^(Deliver to |Add an address)/ });
			// Read out in full, though cut off on screen.
			if (addresses.length) await expect(link).toHaveAccessibleName(`Deliver to ${longStreet}`);
			await link.focus();
			await page.keyboard.press('Enter');
			await expect(dialog(page)).toBeVisible();
			if (addresses.length) await inDialog(page, 'Add a new address').click();
			await fill(page);
			const width = await page.evaluate(() => document.documentElement.scrollWidth);
			expect(width).toBeLessThanOrEqual(360);
			await inDialog(page, 'Save and deliver here').click();

			await expect(dialog(page)).toBeHidden();
			await expect(menu).toBeFocused();
			expect(await defaultStreet(email)).toBe('Cabin road 3');
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				360
			);
		});
	}
});

test('wrong fields, no answer and 20 addresses say so and keep what was typed', async ({
	page
}) => {
	const { email } = await signedIn(page, ['Home', 'Homestreet 1']);
	await open(page);
	await inDialog(page, 'Add a new address').click();
	await fill(page, '12');
	await inDialog(page, 'Save and deliver here').click();
	await expect(field(page, 'Postcode')).toHaveAttribute('aria-invalid', 'true');
	await expect(field(page, 'Postcode')).toBeFocused();
	await expectKept(page, '12');

	await field(page, 'Postcode').fill('123 45');
	await page.route('**/delivery-address', (route) => route.abort(), { times: 1 });
	await inDialog(page, 'Save and deliver here').click();
	await expect(said(page)).toHaveText('We could not reach the store. Try again.');
	await expect(said(page)).toBeFocused();
	await expectKept(page);

	await platform.query(
		`insert into addresses (tenant_id, account_id, label, street, postcode, city)
		select tenant_id, id, 'More', 'Street', '12345', 'Stad' from accounts, generate_series(1, 19)
		where tenant_id = $1 and email = $2`,
		[store.tenantId, email]
	);
	await inDialog(page, 'Save and deliver here').click();
	await expect(said(page)).toContainText('You can save at most 20 addresses.');
	await expectKept(page);
	expect(await stored(email)).toHaveLength(20);
});

test('a list that cannot be fetched can be asked for again', async ({ page }) => {
	await signedIn(page, ['Home', 'Homestreet 1']);
	await page.route('**/delivery-address', (route) => route.fulfill({ status: 500, body: 'x' }), {
		times: 1
	});
	await open(page);
	await expect(said(page)).toContainText('We could not reach the store.');
	await inDialog(page, 'Try again').click();
	await expect(dialog(page).getByRole('radio', { name: /^Home/ })).toBeChecked();
});

test('a double click while the store is slow saves the address once', async ({ page }) => {
	const { email } = await signedIn(page, ['Home', 'Homestreet 1']);
	await open(page);
	await inDialog(page, 'Add a new address').click();
	await fill(page);
	let sent = 0;
	await page.route('**/delivery-address', async (route) => {
		sent++;
		await new Promise((resolve) => setTimeout(resolve, 500));
		await route.continue();
	});
	await inDialog(page, 'Save and deliver here').dblclick();
	await expect(dialog(page)).toBeHidden();
	expect(sent).toBe(1);
	expect(await stored(email)).toHaveLength(2);
});

test('saving again after the answer was lost adds nothing', async ({ page }) => {
	const { email } = await signedIn(page, ['Home', 'Homestreet 1']);
	await open(page);
	await inDialog(page, 'Add a new address').click();
	await fill(page);
	await page.route(
		'**/delivery-address',
		async (route) => {
			// Sent from here, because the route's own fetch does not resolve the store's hostname.
			const reply = await request(host, '/delivery-address', {
				method: 'POST',
				headers: await route.request().allHeaders(),
				body: route.request().postData()!
			});
			expect(reply.status).toBe(200);
			await route.abort();
		},
		{ times: 1 }
	);
	await inDialog(page, 'Save and deliver here').click();
	await expect(said(page)).toContainText('We could not reach the store.');
	await expectKept(page);
	expect(await stored(email)).toHaveLength(2);

	await inDialog(page, 'Save and deliver here').click();
	await expect(dialog(page)).toBeHidden();
	expect(await stored(email)).toHaveLength(2);
	expect(await defaultStreet(email)).toBe('Cabin road 3');
});

test('the store name stays whole beside a long street, from 1024 px', async ({ page }) => {
	await signedIn(page, ['Home', longStreet]);
	for (const width of [1024, 1100, 1150, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto(at(host, '/c/fruit'));
		await ready(page);
		const banner = page.getByRole('banner');
		await expect(button(page)).toBeVisible();
		// One line of the name, and one row of the header.
		const name = await banner.getByText('FreshMart', { exact: true }).boundingBox();
		expect(name!.height).toBeLessThan(36);
		const search = await banner.getByRole('search').boundingBox();
		expect(search!.width).toBeGreaterThanOrEqual(230);
		const street = await button(page).boundingBox();
		expect(Math.abs(street!.y + street!.height / 2 - search!.y - search!.height / 2)).toBeLessThan(
			8
		);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width
		);
	}
});

test('an address deleted meanwhile says so', async ({ page }) => {
	const { email } = await signedIn(page, ['Home', 'Homestreet 1'], ['Work', 'Workstreet 2']);
	await open(page);
	await dialog(page).getByRole('radio', { name: /^Work/ }).check();
	await platform.query(
		`delete from addresses where tenant_id = $1 and street = 'Workstreet 2' and account_id =
		(select id from accounts where tenant_id = $1 and email = $2)`,
		[store.tenantId, email]
	);
	await inDialog(page, 'Deliver here').click();
	await expect(said(page)).toContainText('no longer exists');
	await expect(dialog(page).getByRole('radio')).toHaveCount(1);
});

test('being signed out meanwhile says so', async ({ page }) => {
	await signedIn(page);
	await open(page);
	await fill(page);
	await page.context().clearCookies();
	await inDialog(page, 'Save and deliver here').click();
	await expect(said(page)).toContainText('You have been signed out.');
	await expect(said(page).getByRole('link', { name: 'Sign in' })).toBeVisible();
	await expectKept(page);
});

test('says before saving where the store does not deliver, and still saves', async ({ page }) => {
	const { email } = await signedIn(page, ['Away', 'Farstreet 9', '99999']);
	await open(page);
	await expect(
		dialog(page).getByRole('radio', { name: /We do not deliver to 999 99 yet/ })
	).toBeVisible();
	await inDialog(page, 'Add a new address').click();
	await fill(page, '888 88');
	await expect(dialog(page).getByText('We do not deliver to 888 88 yet')).toBeVisible();
	await inDialog(page, 'Save and deliver here').click();
	await expect(dialog(page)).toBeHidden();
	expect(await defaultStreet(email)).toBe('Cabin road 3');
});

test('the checkout starts with the address and follows a change', async ({ page }) => {
	const { cookie } = await signedIn(page, ['Home', 'Homestreet 1'], ['Work', 'Workstreet 2']);
	await form('/cart/data', { change: 'add', product: apples }, { cookie });
	await page.goto(at(host, '/checkout'));
	await ready(page);
	const main = (name: string) => page.getByRole('main').getByRole('textbox', { name, exact: true });
	await expect(main('Street and number')).toHaveValue('Homestreet 1');
	await main('Full name').fill('Ada Test');
	await main('Phone').fill('070 174 06 05');
	await main('Email').fill('ada@example.com');
	await main('Note to the driver (optional)').fill('Ring.');
	const key = await page.locator('input[name="key"]').inputValue();

	await button(page).click();
	await inDialog(page, 'Add a new address').click();
	await fill(page, '999 99');
	await inDialog(page, 'Save and deliver here').click();

	await expect(main('Street and number')).toHaveValue('Cabin road 3');
	await expect(main('Postcode')).toHaveValue('99999');
	await expect(page.getByText('We do not deliver to 999 99 yet').first()).toBeVisible();
	await expect(
		page.getByRole('combobox', { name: 'Saved addresses' }).locator('option:checked')
	).toHaveText('Cabin: Cabin road 3');
	await expect(main('Full name')).toHaveValue('Ada Test');
	await expect(main('Phone')).toHaveValue('070 174 06 05');
	await expect(main('Email')).toHaveValue('ada@example.com');
	await expect(main('Note to the driver (optional)')).toHaveValue('Ring.');
	await expect(page.locator('input[name="key"]')).toHaveValue(key);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	for (const width of [360, 1280]) {
		test(`the link leads to the addresses, at ${width} px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			const { email } = await signedIn(page, ['Home', 'Homestreet 1'], ['Work', 'Workstreet 2']);
			await page.goto(at(host, '/c/fruit'));
			await button(page).click();
			await expect(page.getByRole('heading', { level: 1, name: 'Addresses' })).toBeVisible();
			await page.getByRole('button', { name: 'Make default: Work' }).click();
			await expect(button(page)).toHaveAccessibleName(/Workstreet 2$/);
			expect(await defaultStreet(email)).toBe('Workstreet 2');
		});
	}
});

test('a guest sees no button, and pages with an address are never kept in a shared cache', async ({
	page
}) => {
	await page.goto(at(host, '/c/fruit'));
	await ready(page);
	await expect(button(page)).toHaveCount(0);
	const { cookie } = await signedIn(page, ['Home', 'Secretstreet 1']);
	for (const path of ['/', '/c/fruit', '/c/fruit/__data.json']) {
		const reply = await request(host, path, { headers: { cookie } });
		expect(reply.status).toBe(200);
		expect(reply.body).toContain('Secretstreet 1');
		expect(reply.headers['cache-control']).toBe('private, no-store');
	}
	const guest = await request(host, '/delivery-address');
	expect(guest.status).toBe(401);
	expect(guest.body).not.toContain('Secretstreet');
});

test('in Swedish', async ({ page }) => {
	await signedIn(page, ['Home', 'Homestreet 1']);
	await page.context().addCookies([{ name: 'PARAGLIDE_LOCALE', value: 'sv', url: at(host, '/') }]);
	await page.goto(at(host, '/c/fruit'));
	await ready(page);
	await page.getByRole('banner').getByRole('link', { name: 'Leverera till Homestreet 1' }).click();
	const asking = page.getByRole('dialog', { name: 'Vart ska vi leverera?' });
	await asking.getByRole('button', { name: 'Leverera hit' }).click();
	await expect(asking).toBeHidden();
	await expect(
		page.getByText('Levererar till Homestreet 1').filter({ visible: true }).first()
	).toBeVisible();
});
