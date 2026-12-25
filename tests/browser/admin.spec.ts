// Who gets into the store admin, and its layout, against the built app.
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';

const password = 'Abcdef1!';
type Role = 'customer' | 'staff' | 'owner';

/** Every page and endpoint under /admin, found from the files. A parameter is filled with 1. */
const adminPaths = [
	...new Set(
		readdirSync('src/routes/admin', { recursive: true, encoding: 'utf8' })
			.filter((file) => /(^|\/)\+(page\.svelte|server\.ts)$/.test(file))
			.map((file) =>
				`/admin/${file}`
					.replace(/\/\+[^/]+$/, '')
					.replace(/\/\([^)]+\)/g, '')
					.replace(/\[[^\]]+\]/g, '1')
			)
	)
].sort();

let platform: pg.Pool;
let store: TestStore;
let other: TestStore;
let host: string;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'admin');
	other = await addStore(platform, 'admin-other');
	host = `${store.slug}.localhost`;
	await platform.query(
		"update tenant_settings set default_locale = 'en', brand_color = '#1f4e7a' where tenant_id = any($1)",
		[[store.tenantId, other.tenantId]]
	);
});
test.afterAll(async () => {
	await platform.end();
});

let ip: string;
test.beforeEach(async ({ page }) => {
	ip = randomUUID();
	await page.setExtraHTTPHeaders({ 'x-forwarded-proto': 'http', 'x-forwarded-for': ip });
});

async function addPerson(role: Role, firstName = 'Sara') {
	const email = `${randomUUID()}@example.com`;
	await platform.query(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role, first_name, last_name)
		values ($1, $2, $3, now(), $4, $5, 'Lindqvist')`,
		[store.tenantId, email, await hashPassword(password), role, firstName]
	);
	return email;
}

/** The page's script has run. */
const ready = (page: Page) => page.waitForLoadState('networkidle');

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const menu = (page: Page) => page.getByRole('navigation', { name: /^(Menu|Meny)$/ });
const accountButton = (page: Page) => button(page, /^(Account|Konto): /);

async function fillSignIn(page: Page, email: string) {
	await page.getByRole('textbox', { name: 'Email address' }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await button(page, /^Sign in$/).click();
}

/** Signs in a new person of this role and gives the session's Cookie header. */
async function signIn(page: Page, role: Role, firstName?: string) {
	const email = await addPerson(role, firstName);
	await page.goto(at(host, '/login'));
	await ready(page);
	await fillSignIn(page, email);
	await page.waitForURL(at(host, '/'));
	const cookie = (await page.context().cookies()).find(({ name }) => name === 'session')!;
	return { email, cookie: `session=${cookie.value}` };
}

/** A page view, a data request, a posted form and a form sent by script. */
async function everyKind(hostname: string, path: string, cookie?: string) {
	const headers = { ...(cookie && { cookie }), accept: 'text/html' };
	const form = {
		...headers,
		origin: at(hostname, ''),
		'content-type': 'application/x-www-form-urlencoded'
	};
	return {
		view: await request(hostname, path, { headers }),
		data: await request(hostname, `${path}/__data.json`, { headers }),
		post: await request(hostname, `${path}?/save`, { method: 'POST', headers: form, body: '' }),
		script: await request(hostname, `${path}?/save`, {
			method: 'POST',
			headers: { ...form, accept: 'application/json', 'x-sveltekit-action': 'true' },
			body: ''
		})
	};
}

test('the admin routes are found', () => {
	expect(adminPaths).toEqual(
		expect.arrayContaining(['/admin', '/admin/deliveries', '/admin/orders'])
	);
});

test('a visitor is sent to sign in, from every address and kind of request', async () => {
	for (const path of adminPaths) {
		const replies = await everyKind(host, path);
		const location = `/login?next=${encodeURIComponent(path)}`;
		for (const reply of [replies.view, replies.post]) {
			expect(reply.status, path).toBe(303);
			expect(reply.headers.location, path).toBe(location);
		}
		for (const reply of [replies.data, replies.script])
			expect(JSON.parse(reply.body), path).toMatchObject({ type: 'redirect', location });
		for (const reply of Object.values(replies))
			expect(reply.headers['cache-control'], path).toContain('no-store');
		expect(replies.view.headers['x-robots-tag']).toBe('noindex');
	}
});

test('a customer gets 403, from every address and kind of request', async ({ page }) => {
	const { cookie } = await signIn(page, 'customer');
	for (const path of adminPaths) {
		const replies = await everyKind(host, path, cookie);
		for (const [kind, reply] of Object.entries(replies)) {
			expect(reply.status, `${kind} ${path}`).toBe(403);
			expect(reply.headers['cache-control'], `${kind} ${path}`).toBe('no-store');
			expect(reply.headers['x-robots-tag'], `${kind} ${path}`).toBe('noindex');
		}
		expect(replies.view.body).toContain('No access');
		expect(replies.post.body).toContain('No access');
		expect(replies.data.body).not.toContain('nodes');
	}

	await page.goto(at(host, '/admin/orders'));
	await expect(heading(page, 'No access')).toBeVisible();
	await expect(menu(page)).toHaveCount(0);
	await page.getByRole('link', { name: 'To the shop' }).click();
	await expect(page).toHaveURL(at(host, '/'));
});

test('staff of one store get nothing from another store with the same cookie', async ({ page }) => {
	const { cookie } = await signIn(page, 'staff');
	const mine = await request(host, '/admin/orders', { headers: { cookie, accept: 'text/html' } });
	expect(mine.status).toBe(200);
	const theirs = await everyKind(`${other.slug}.localhost`, '/admin/orders', cookie);
	expect(theirs.view.status).toBe(303);
	expect(theirs.view.headers.location).toBe('/login?next=%2Fadmin%2Forders');
});

test('someone who becomes a customer again is refused on the next request', async ({ page }) => {
	const { email } = await signIn(page, 'staff');
	await page.goto(at(host, '/admin/orders'));
	await ready(page);
	await platform.query("update accounts set role = 'customer' where email = $1", [email]);

	await menu(page).getByRole('link', { name: 'Deliveries' }).click();
	await expect(heading(page, 'No access')).toBeVisible();
	await expect(heading(page, 'Deliveries')).toHaveCount(0);
});

test('signing in from an admin page returns to it', async ({ page }) => {
	const email = await addPerson('staff');
	await page.goto(at(host, '/admin/deliveries'));
	await ready(page);
	await fillSignIn(page, email);
	await expect(page).toHaveURL(at(host, '/admin/deliveries'));
	await expect(heading(page, 'Deliveries')).toBeVisible();
	await expect(page).toHaveTitle('Deliveries | Store admin');
});

test('the shop links staff and owners to a green admin, never customers', async ({ page }) => {
	const brand = () =>
		page.evaluate(() =>
			getComputedStyle(document.documentElement).getPropertyValue('--color-brand-800')
		);
	for (const role of ['staff', 'owner'] as const) {
		await page.context().clearCookies();
		await signIn(page, role);
		await ready(page);
		const shopColour = await brand();
		expect(shopColour).not.toBe('#0d4f3c');
		await button(page, /^Account$/).click();
		await page.getByRole('link', { name: 'Admin', exact: true }).click();
		// /admin leads to the orders.
		await expect(page).toHaveURL(at(host, '/admin/orders'));
		await expect(heading(page, 'Orders')).toBeVisible();
		await expect.poll(brand).toBe('#0d4f3c');
		await page.reload();
		expect(await brand()).toBe('#0d4f3c');
		await expect(accountButton(page)).toContainText(role === 'owner' ? 'Owner' : 'Staff');
	}

	await page.context().clearCookies();
	await signIn(page, 'customer');
	await ready(page);
	await button(page, /^Account$/).click();
	await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
});

test('the account menu changes the language, stays on the page and signs out', async ({ page }) => {
	await signIn(page, 'owner');
	await page.goto(at(host, '/admin/deliveries'));
	await accountButton(page).click();
	await button(page, 'Svenska').click();
	await expect(page).toHaveURL(at(host, '/admin/deliveries'));
	await expect(heading(page, 'Leveranser')).toBeVisible();

	await accountButton(page).click();
	await button(page, 'Logga ut').click();
	await expect(page).toHaveURL(at(host, '/'));
	await page.goto(at(host, '/admin/orders'));
	await expect(page).toHaveURL(at(host, '/login?next=%2Fadmin%2Forders'));
});

test('the layout fits every width in both languages, with menus for the keyboard', async ({
	page
}) => {
	await signIn(page, 'owner', 'Alexandrinaelisabethvictoria');
	await platform.query('update tenants set name = $2 where id = $1', [
		store.tenantId,
		'Matbodenvidgamlahamntorget i Norra Kvarteret'
	]);
	for (const [locale, deliveries] of [
		['en', 'Deliveries'],
		['sv', 'Leveranser']
	]) {
		await page.context().addCookies([{ name: 'PARAGLIDE_LOCALE', value: locale, url: at(host) }]);
		for (const width of [360, 768, 1024, 1280]) {
			await page.setViewportSize({ width, height: 700 });
			await page.goto(at(host, '/admin/orders'));
			await ready(page);
			const where = `${locale} ${width}`;
			const cut = await page.evaluate(() =>
				[...document.querySelectorAll('nav a, header a, h1, main p')]
					.filter((element) => element.checkVisibility())
					.filter((element) => element.scrollWidth > element.clientWidth)
					.map((element) => element.textContent)
			);
			expect(cut, where).toEqual([]);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
				where
			).toBeLessThanOrEqual(width);

			// One menu is shown, and Tab and Enter use it.
			await expect(menu(page)).toHaveCount(1);
			const link = menu(page).getByRole('link', { name: deliveries });
			await link.focus();
			await page.keyboard.press('Enter');
			await expect(page).toHaveURL(at(host, '/admin/deliveries'));

			await accountButton(page).focus();
			await page.keyboard.press('Enter');
			const signOut = button(page, /^(Sign out|Logga ut)$/);
			await expect(signOut).toBeInViewport();
			await page.keyboard.press('Tab');
			await expect(button(page, 'Svenska')).toBeFocused();
			await page.keyboard.press('Escape');
			await expect(signOut).toBeHidden();
		}
	}
});
