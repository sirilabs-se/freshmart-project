// The profile and the addresses of a signed-in customer, against the built app.
import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type pg from 'pg';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';

const password = 'Abcdef1!';
const chosen = 'Mnopqr3#';

let platform: pg.Pool;
let store: TestStore;
let host: string;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'account');
	host = `${store.slug}.localhost`;
	await platform.query("update tenant_settings set default_locale = 'en' where tenant_id = $1", [
		store.tenantId
	]);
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

const form = (path: string, values: Record<string, string>, cookie = '') =>
	request(host, path, {
		method: 'POST',
		headers: {
			origin: at(host, ''),
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'text/html',
			'x-forwarded-for': ip,
			...(cookie && { cookie })
		},
		body: new URLSearchParams(values).toString()
	});

/** A confirmed account over plain HTTP, with its session cookie. */
async function account() {
	const email = `${randomUUID()}@example.com`;
	await form('/register', { email, password, confirmPassword: password, terms: 'yes' });
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1 and tenant_id = $2`,
		[email, store.tenantId]
	);
	const token = new URL(rows[0].link).searchParams.get('token')!;
	const reply = await form(`/verify-email?/confirm&token=${token}`, { token, password });
	const cookie = reply.headers['set-cookie']!.find((c) => c.startsWith('session='))!;
	return { email, cookie: cookie.split(';')[0] };
}

const accountRows = async (email: string) =>
	(
		await platform.query<Record<string, unknown>>(
			'select * from accounts where email = $1 and tenant_id = $2',
			[email, store.tenantId]
		)
	).rows;
const addressRows = async (email: string) =>
	(
		await platform.query<{ id: string; label: string; street: string; is_default: boolean }>(
			`select a.id, a.label, a.street, a.is_default from addresses a
			join accounts c on c.id = a.account_id where c.email = $1 and c.tenant_id = $2 order by a.id`,
			[email, store.tenantId]
		)
	).rows;

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const passwordField = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const said = (page: Page, text: string) =>
	page.getByRole('status').filter({ hasText: text }).first();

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

/** Moves to the field with the keyboard and replaces what is in it. */
async function type(page: Page, target: Locator, text: string) {
	await tabTo(page, target);
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type(text);
}

async function press(page: Page, target: Locator) {
	await tabTo(page, target);
	await page.keyboard.press('Enter');
}

/** Signs in on the page, coming from the address the visitor asked for. */
async function signIn(page: Page, email: string, secret = password) {
	await type(page, field(page, 'Email address'), email);
	await type(page, passwordField(page, 'Password'), secret);
	await page.keyboard.press('Enter');
}

async function addAddress(page: Page, label: string, street: string) {
	await press(page, link(page, 'New address'));
	await type(page, field(page, 'Name'), label);
	await type(page, field(page, 'Street and number'), street);
	await type(page, field(page, 'Postcode'), '12345');
	await type(page, field(page, 'City'), 'Town');
	await press(page, button(page, 'Save address'));
	await expect(said(page, 'Address saved')).toBeAttached();
	await expect(page.getByRole('heading', { level: 2, name: label })).toBeVisible();
}

/** The card of one address. */
const card = (page: Page, label: string) =>
	page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: label }) });

/** Profile, addresses, password and deleting, with the keyboard only. */
async function journey(page: Page) {
	const { email } = await account();

	// Without a session: to the sign-in page, and back.
	await page.goto(at(host, '/account'));
	await expect(heading(page, 'Sign in')).toBeVisible();
	await signIn(page, email);
	await expect(page).toHaveURL(at(host, '/account/profile'));
	await expect(heading(page, 'Profile')).toBeVisible();
	await noSidewaysScroll(page);
	await expect(field(page, 'Email')).toBeDisabled();
	await expect(field(page, 'Email')).toHaveValue(email);

	// Details.
	await press(page, button(page, 'Save details'));
	await expect(field(page, 'First name')).toBeFocused();
	await expect(field(page, 'First name')).toHaveAccessibleDescription('Enter your first name');
	await page.keyboard.type('Anna');
	await type(page, field(page, 'Last name'), 'Exempel');
	await type(page, field(page, 'Phone'), '070-174 06 05');
	await press(page, button(page, 'Save details'));
	await expect(said(page, 'Your details are saved')).toBeAttached();
	await expect(field(page, 'Phone')).toHaveValue('+46701740605');
	await press(page, button(page, 'Account'));
	await expect(page.locator('#account').getByText('Anna Exempel')).toBeInViewport();
	await noSidewaysScroll(page);
	await press(page, page.locator('#account').getByRole('link', { name: 'Addresses' }));

	// Addresses.
	await expect(heading(page, 'Addresses')).toBeVisible();
	const nav = page.getByRole('navigation', { name: 'Account' });
	await expect(nav.getByRole('link', { name: 'Addresses' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(page.locator('#account')).toBeHidden();
	await expect(page.getByText('No addresses yet')).toBeVisible();
	await noSidewaysScroll(page);
	await press(page, link(page, 'New address'));
	await press(page, button(page, 'Save address'));
	await expect(field(page, 'Name')).toBeFocused();
	await expect(field(page, 'Name')).toHaveAccessibleDescription(/Give the address a name/);
	await noSidewaysScroll(page);
	await page.goto(at(host, '/account/addresses'));
	await addAddress(page, 'Home', 'Street 1');
	await addAddress(page, 'Work', 'Street 2');
	await expect(card(page, 'Home').getByText('Default', { exact: true })).toBeVisible();
	await expect(card(page, 'Home').getByText('123 45 Town')).toBeVisible();

	await press(page, button(page, 'Make default: Work'));
	await expect(said(page, 'Your default address is changed')).toBeAttached();
	await expect(card(page, 'Work').getByText('Default', { exact: true })).toBeVisible();

	await press(page, link(page, 'Edit Home'));
	await expect(field(page, 'Street and number')).toHaveValue('Street 1');
	await type(page, field(page, 'Street and number'), 'Street 3');
	await press(page, button(page, 'Save address'));
	await expect(card(page, 'Home').getByText('Street 3')).toBeVisible();
	await noSidewaysScroll(page);

	// Deleting asks first.
	await press(page, link(page, 'Delete Work'));
	await expect(page.getByText('The address will be removed from your account.')).toBeVisible();
	await noSidewaysScroll(page);
	expect(await addressRows(email)).toHaveLength(2);
	await press(page, button(page, 'Delete address'));
	await expect(said(page, 'Address deleted')).toBeAttached();
	await expect(page.getByRole('heading', { level: 2, name: 'Work' })).toBeHidden();
	await expect(card(page, 'Home').getByText('Default', { exact: true })).toBeVisible();

	// The password.
	await press(
		page,
		page.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: 'Profile' })
	);
	await expect(heading(page, 'Profile')).toBeVisible();
	await type(page, passwordField(page, 'Current password'), 'wrong');
	await type(page, passwordField(page, 'New password'), chosen);
	await type(page, passwordField(page, 'Confirm password'), chosen);
	await page.keyboard.press('Enter');
	await expect(passwordField(page, 'Current password')).toHaveAccessibleDescription(
		'That is not your password. Try again.'
	);
	await expect(passwordField(page, 'New password')).toHaveValue('');
	await type(page, passwordField(page, 'Current password'), password);
	await type(page, passwordField(page, 'New password'), chosen);
	await type(page, passwordField(page, 'Confirm password'), chosen);
	await page.keyboard.press('Enter');
	await expect(said(page, 'Your password is changed.')).toBeAttached();
	await expect(passwordField(page, 'Current password')).toHaveValue('');
	await noSidewaysScroll(page);

	// Deleting the account.
	await type(page, passwordField(page, 'Your password, to confirm'), password);
	await press(page, button(page, 'Delete account'));
	await expect(passwordField(page, 'Your password, to confirm')).toHaveAccessibleDescription(
		'That is not your password. Try again.'
	);
	expect(await accountRows(email)).toHaveLength(1);
	await type(page, passwordField(page, 'Your password, to confirm'), chosen);
	await press(page, button(page, 'Delete account'));
	await expect(page).toHaveURL(at(host, '/?deleted'));
	await expect(said(page, 'Your account is deleted.')).toBeVisible();
	await expect(link(page, 'Sign in')).toBeVisible();
	await noSidewaysScroll(page);
	expect(await accountRows(email)).toEqual([]);
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
		test.use({ javaScriptEnabled });
		for (const width of [1280, 360]) {
			test.describe(`at ${width} px`, () => {
				test.use({ viewport: { width, height: 800 } });
				test('profile, addresses, password and deleting, by keyboard', async ({ page }) => {
					await journey(page);
				});
			});
		}
	});
}

const address = {
	label: 'Home',
	street: 'Street 1',
	details: '',
	postcode: '12345',
	city: 'Town'
};

test('the account pages are private, and every action needs a session', async () => {
	for (const path of ['/account', '/account/profile', '/account/addresses?new']) {
		const reply = await request(host, path);
		expect([path, reply.status, reply.headers.location]).toEqual([
			path,
			303,
			`/login?next=${encodeURIComponent(path)}`
		]);
	}
	const { email, cookie } = await account();
	await form('/account/addresses?/save', address, cookie);
	const [{ id }] = await addressRows(email);
	for (const path of ['/account/profile', '/account/addresses']) {
		const reply = await request(host, path, { headers: { cookie } });
		expect(reply.headers['cache-control']).toBe('no-store');
		expect(reply.headers['x-robots-tag']).toBe('noindex');
	}
	const before = [await accountRows(email), await addressRows(email)];
	const actions: [string, Record<string, string>][] = [
		['/account/profile?/details', { firstName: 'X', lastName: 'X', phone: '0701740605' }],
		[
			'/account/profile?/password',
			{ current: password, password: chosen, confirmPassword: chosen }
		],
		['/account/profile?/delete', { deletePassword: password }],
		['/account/addresses?/save', address],
		['/account/addresses?/setDefault', { id }],
		['/account/addresses?/delete', { id }]
	];
	for (const [path, values] of actions) {
		const reply = await form(path, values);
		expect([path, reply.status, reply.headers.location]).toEqual([
			path,
			303,
			`/login?next=${encodeURIComponent(path.split('?')[0])}`
		]);
	}
	expect([await accountRows(email), await addressRows(email)]).toEqual(before);
});

test("another account's address is not found, and stays as it was", async () => {
	const owner = await account();
	const intruder = await account();
	await form('/account/addresses?/save', address, owner.cookie);
	const before = await addressRows(owner.email);
	const [{ id }] = before;

	for (const query of [`?edit=${id}`, `?delete=${id}`, '?edit=nothing']) {
		const reply = await request(host, `/account/addresses${query}`, {
			headers: { cookie: intruder.cookie }
		});
		expect([query, reply.status]).toEqual([query, 404]);
		expect(reply.body).not.toContain('Street 1');
	}
	const changes: [string, Record<string, string>][] = [
		['save', { ...address, id, street: 'Mine' }],
		['setDefault', { id }],
		['delete', { id }],
		['delete', { id: 'nothing' }]
	];
	for (const [action, values] of changes) {
		const reply = await form(`/account/addresses?/${action}`, values, intruder.cookie);
		expect([action, reply.status]).toEqual([action, 404]);
	}
	expect(await addressRows(owner.email)).toEqual(before);
});

test('control characters and invisible texts are refused, not stored', async () => {
	const { email, cookie } = await account();
	const details = { firstName: 'Anna', lastName: 'Exempel', phone: '0701740605' };
	const before = await accountRows(email);
	for (const firstName of ['A\u0000', 'A\r\nBcc: x', '\u200b']) {
		const reply = await form('/account/profile?/details', { ...details, firstName }, cookie);
		expect([firstName, reply.status]).toEqual([firstName, 400]);
	}
	for (const street of ['A\u0000', 'A\r\nBcc: x', '\u200b']) {
		const reply = await form('/account/addresses?/save', { ...address, street }, cookie);
		expect([street, reply.status]).toEqual([street, 400]);
	}
	expect([await accountRows(email), await addressRows(email)]).toEqual([before, []]);

	// An optional text with nothing to show is left out.
	await form('/account/addresses?/save', { ...address, details: '\u200b' }, cookie);
	const { rows } = await platform.query(
		'select a.details from addresses a join accounts c on c.id = a.account_id where c.email = $1',
		[email]
	);
	expect(rows).toEqual([{ details: null }]);
});

for (const role of ['staff', 'owner']) {
	test(`an account with the role ${role} cannot delete itself`, async ({ page }) => {
		const { email, cookie } = await account();
		await platform.query('update accounts set role = $2 where email = $1', [email, role]);
		const profile = await request(host, '/account/profile', { headers: { cookie } });
		expect(profile.body).toContain('Change password');
		expect(profile.body).not.toContain('Delete account');

		// A request made by hand.
		const reply = await form('/account/profile?/delete', { deletePassword: password }, cookie);
		expect(reply.status).toBe(403);
		expect(await accountRows(email)).toHaveLength(1);
		await page.goto(at(host, '/'));
	});
}
