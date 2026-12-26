// Platform admin against the built app: sign-in and the list of stores, on admin.localhost.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import { platformPool } from '../db/connections.ts';
import { addOrder } from '../db/order-data.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';

const password = 'Abcdef1!';
const host = 'admin.localhost';
let platform: pg.Pool;
let store: TestStore;
let email: string;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'platform-list');
	await addOrder(platform, store);
	email = `${randomUUID()}@example.com`;
	await platform.query('insert into platform_admins (email, password_hash) values ($1, $2)', [
		email,
		await hashPassword(password)
	]);
});
test.afterAll(async () => {
	await platform.end();
});
test.beforeEach(async ({ page }) => {
	await page.setExtraHTTPHeaders({
		'x-forwarded-proto': 'http',
		'x-forwarded-for': randomUUID()
	});
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const emailField = (page: Page) => page.getByRole('textbox', { name: 'Email address' });
const passwordField = (page: Page) => page.getByLabel('Password', { exact: true });

async function open(page: Page, path: string) {
	await page.goto(at(host, path));
	await page.waitForLoadState('networkidle');
}

async function fill(page: Page, given = password) {
	await emailField(page).fill(email);
	await passwordField(page).fill(given);
}

async function noSidewaysScroll(page: Page) {
	for (const width of [360, 768, 1024, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		const over = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(over, `${page.url()} at ${width}`).toBeLessThanOrEqual(0);
	}
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`platform admin ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
		test.use({ javaScriptEnabled });

		test('signs in, finds a store and signs out, by keyboard', async ({ page, context }) => {
			await open(page, '/platform');
			await expect(page).toHaveURL(at(host, '/platform/login'));
			await noSidewaysScroll(page);

			await fill(page, 'Wrong111!');
			await passwordField(page).press('Enter');
			await expect(page.getByRole('alert')).toContainText('not correct');
			await expect(emailField(page)).toHaveValue(email);
			await fill(page);
			await passwordField(page).press('Enter');
			await expect(page).toHaveURL(at(host, '/platform'));

			const cookie = (await context.cookies()).find((c) => c.name === 'platform_session')!;
			expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', domain: host });
			const hours = (cookie.expires - Date.now() / 1000) / 3600;
			expect(hours).toBeGreaterThan(11.9);
			expect(hours).toBeLessThanOrEqual(12);

			await page.getByRole('searchbox', { name: 'Name or address' }).fill(store.slug);
			await page.keyboard.press('Enter');
			const row = page.getByRole('listitem').filter({ hasText: store.name });
			await expect(page.getByRole('listitem')).toHaveCount(1);
			await expect(row).toContainText('Active');
			await expect(row.getByRole('definition').last()).toHaveText('1');
			await expect(row.getByRole('link', { name: `${store.slug}.localhost` })).toHaveAttribute(
				'href',
				at(`${store.slug}.localhost`)
			);
			// Nothing about a customer or an amount is sent.
			const html = await page.content();
			for (const secret of ['Testsson', 'Testgatan', '46701740605', '6900', '69,00', '69.00'])
				expect(html).not.toContain(secret);
			await noSidewaysScroll(page);

			await page.getByRole('searchbox').fill(`none-${randomUUID()}`);
			await button(page, 'Search').click();
			await expect(page.getByText('No store matches your search.')).toBeVisible();

			await button(page, 'Sign out').press('Enter');
			await expect(page).toHaveURL(at(host, '/platform/login'));
			await context.addCookies([cookie]);
			await page.goto(at(host, '/platform'));
			await expect(page).toHaveURL(at(host, '/platform/login'));
		});
	});
}

test('a lost connection keeps what is typed', async ({ page }) => {
	await open(page, '/platform/login');
	await fill(page);
	await page.route('**/*', (route) =>
		route.request().method() === 'POST' ? route.abort() : route.fallback()
	);
	await button(page, 'Sign in').click();
	await expect(page.getByRole('alert')).toContainText('Check the connection');
	await expect(emailField(page)).toHaveValue(email);
	await expect(passwordField(page)).toHaveValue(password);
});

test('too many tries are refused', async ({ page }) => {
	await open(page, '/platform/login');
	for (let i = 0; i < 10; i++) {
		await fill(page, 'Wrong111!');
		await button(page, 'Sign in').click();
		await expect(page.getByRole('alert')).toContainText('not correct');
		await expect(passwordField(page)).toBeEditable();
		await page.goto(at(host, '/platform/login'));
		await page.waitForLoadState('networkidle');
	}
	await fill(page);
	await button(page, 'Sign in').click();
	await expect(page.getByRole('alert')).toContainText('Too many tries');
});

test('a store’s session opens nothing on the platform, and the other way round', async ({
	page,
	context
}) => {
	const shop = `${store.slug}.localhost`;
	const owner = `${randomUUID()}@example.com`;
	await platform.query(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role, first_name, last_name)
		values ($1, $2, $3, now(), 'owner', 'Anna', 'Berg')`,
		[store.tenantId, owner, await hashPassword(password)]
	);
	await platform.query(`update tenant_settings set default_locale = 'en' where tenant_id = $1`, [
		store.tenantId
	]);
	await page.goto(at(shop, '/login'));
	await page.waitForLoadState('networkidle');
	await emailField(page).fill(owner);
	await passwordField(page).fill(password);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(shop, '/'));
	const session = (await context.cookies()).find((c) => c.name === 'session')!;

	// The owner's password on the platform, and the owner's cookie under either name.
	await open(page, '/platform/login');
	await emailField(page).fill(owner);
	await passwordField(page).fill(password);
	await button(page, 'Sign in').click();
	await expect(page.getByRole('alert')).toContainText('not correct');
	const platformReply = (cookie: string) => request(host, '/platform', { headers: { cookie } });
	for (const name of ['session', 'platform_session'])
		expect((await platformReply(`${name}=${session.value}`)).headers.location, name).toBe(
			'/platform/login'
		);

	await open(page, '/platform/login');
	await fill(page);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(host, '/platform'));
	const admin = (await context.cookies()).find((c) => c.name === 'platform_session')!;
	for (const name of ['session', 'platform_session']) {
		const reply = await request(shop, '/admin', {
			headers: { cookie: `${name}=${admin.value}`, accept: 'text/html' }
		});
		expect(reply.status, name).toBe(303);
		expect(reply.headers.location, name).toContain('/login');
	}
});

test('every answer under /platform is kept by no cache or search engine, and names no store', async () => {
	for (const path of ['/platform', '/platform/login']) {
		const reply = await request(host, path, { headers: { accept: 'text/html' } });
		expect(reply.headers['cache-control'], path).toBe('no-store');
		expect(reply.headers['x-robots-tag'], path).toBe('noindex');
	}
	const login = await request(host, '/platform/login');
	expect(login.body).toContain('<html lang="en"');
	expect(login.body.toLowerCase()).not.toMatch(/freshmart|fresh mart/);
	const swedish = await request(host, '/platform/login', {
		headers: { cookie: 'PARAGLIDE_LOCALE=sv' }
	});
	expect(swedish.body).toContain('Plattformsadministration');
	// A form sent without a session runs nothing.
	const sent = await request(host, '/platform?/signOut', {
		method: 'POST',
		headers: { origin: at(host, ''), 'content-type': 'application/x-www-form-urlencoded' },
		body: ''
	});
	expect([sent.status, sent.headers.location]).toEqual([303, '/platform/login']);
});

test('store pages are not on the platform’s hostname', async () => {
	for (const path of ['/login', '/cart', '/admin/orders'])
		expect((await request(host, path)).status, path).toBe(404);
});

test('after signing out and pressing Back, the first sign-in works', async ({ page }) => {
	await open(page, '/platform/login');
	await fill(page);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(host, '/platform'));
	await button(page, 'Sign out').click();
	await page.waitForURL(at(host, '/platform/login'));
	await page.waitForLoadState('networkidle');
	await page.goBack();
	await page.waitForLoadState('networkidle');
	// Named, so the form posts to the sign-in whatever address it is shown at.
	await expect(page.locator('form')).toHaveAttribute('action', '/platform/login');
	await fill(page);
	await button(page, 'Sign in').click();
	await expect(page.getByRole('heading', { name: 'Stores' })).toBeVisible();
	await expect(page).toHaveURL(at(host, '/platform'));
});

test('signing out without a connection leaves a page that can be reloaded', async ({ page }) => {
	await open(page, '/platform/login');
	await fill(page);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(host, '/platform'));
	await page.waitForLoadState('networkidle');
	await page.route('**/*', (route) =>
		route.request().method() === 'POST' ? route.abort() : route.fallback()
	);
	// The browser's own "no connection" page, not the app's error page.
	await button(page, 'Sign out').click();
	await page.waitForURL(/^chrome-error:/);
	await page.unrouteAll();
	await open(page, '/platform');
	await expect(page.getByRole('heading', { name: 'Stores' })).toBeVisible();
});
