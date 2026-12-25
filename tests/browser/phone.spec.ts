// The short header of the sign-in pages on a phone, and the colour above a shop page.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at } from './http.ts';

const password = 'Abcdef1!';
const longName = 'Södermalms Livsmedelshall';

let platform: pg.Pool;
let store: TestStore;
let host: string;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'phone');
	host = `${store.slug}.localhost`;
	await platform.query('update tenants set name = $2 where id = $1', [store.tenantId, longName]);
	await platform.query(
		`update tenant_settings set default_locale = 'en', contact_email = 'butik@example.com'
		where tenant_id = $1`,
		[store.tenantId]
	);
	await platform.query(
		"update branches set opening_hours = 'Every day 8–21' where tenant_id = $1",
		[store.tenantId]
	);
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

async function signIn(page: Page) {
	const email = `${randomUUID()}@example.com`;
	await platform.query(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role)
		values ($1, $2, $3, now(), 'customer')`,
		[store.tenantId, email, await hashPassword(password)]
	);
	await page.goto(at(host, '/login'));
	await page.waitForLoadState('networkidle');
	await page.getByRole('textbox', { name: 'Email address' }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await page.waitForURL(at(host, '/'));
}

/** At each width and in both languages: one row, one contact link, nothing sideways. */
async function headerFits(page: Page, path: string) {
	for (const locale of ['en', 'sv']) {
		await page.context().addCookies([{ name: 'PARAGLIDE_LOCALE', value: locale, url: at(host) }]);
		for (const width of [360, 390, 640, 1280]) {
			await page.setViewportSize({ width, height: 700 });
			await page.goto(at(host, path));
			const where = `${locale} ${width} ${path}`;
			const header = page.getByRole('banner');
			const logo = (await header.getByRole('link', { name: longName }).boundingBox())!;
			const button = header.getByRole('link', {
				name: /^(Create account|Sign in|Profile|Skapa konto|Logga in|Profil)$/
			});
			const box = (await button.boundingBox())!;
			expect(box.x, where).toBeGreaterThanOrEqual(logo.x + logo.width);
			expect(Math.abs(box.y + box.height / 2 - (logo.y + logo.height / 2)), where).toBeLessThan(2);
			expect(box.x + box.width, where).toBeLessThanOrEqual(width);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
				where
			).toBeLessThanOrEqual(width);
			// getByRole leaves out what is hidden.
			await expect(page.getByRole('link', { name: /^(Contact|Kontakt)$/ }), where).toHaveCount(1);
		}
	}
}

test('the header of the sign-in pages is one row, and contact is reached', async ({ page }) => {
	for (const path of ['/login', '/register', '/forgot-password', '/reset-password'])
		await headerFits(page, path);
});

test('signed in, the password pages lead to the profile', async ({ page }) => {
	await signIn(page);
	for (const path of ['/forgot-password', '/reset-password']) await headerFits(page, path);
});

const colours = (page: Page) =>
	page.evaluate(() => {
		const colour = (element: Element) => getComputedStyle(element).backgroundColor;
		const bar = document.querySelector('[data-top-bar]');
		return {
			body: colour(document.body),
			page: colour(document.querySelector('main')!.parentElement!),
			bar: bar && colour(bar)
		};
	});

test('the body has the colour of the top bar, and the page stays pale', async ({ page }) => {
	for (const width of [390, 1280]) {
		await page.setViewportSize({ width, height: 700 });
		await page.goto(at(host, '/contact'));
		const withBar = await colours(page);
		expect(withBar.bar).not.toBeNull();
		expect(withBar.body).toBe(withBar.bar);
		expect(withBar.page).not.toBe(withBar.body);
		// A short page shows no green below what is on it.
		const height = await page.evaluate(
			() => document.querySelector('main')!.parentElement!.getBoundingClientRect().height
		);
		expect(height).toBeGreaterThanOrEqual(700);

		await page.goto(at(host, '/login'));
		const without = await colours(page);
		expect(without.bar).toBeNull();
		expect(without.body).toBe(without.page);
		expect(without.body).toBe(withBar.page);
	}
});

test('on a phone the last account link fills its row', async ({ page }) => {
	await signIn(page);
	await page.setViewportSize({ width: 390, height: 700 });
	await page.goto(at(host, '/account/profile'));
	const menu = page.getByRole('navigation', { name: 'Account' });
	const links = await menu.getByRole('link').all();
	const list = (await menu.getByRole('list').boundingBox())!;
	const last = (await links.at(-1)!.boundingBox())!;
	expect(links.length % 2).toBe(1);
	expect(last.width).toBeCloseTo(list.width, 0);
});
