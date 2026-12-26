// Categories and promo codes in the admin, against the built app (ADM-4, ADM-5).
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at } from './http.ts';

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
test.beforeEach(async ({ page }) => {
	store = await addStore(platform, 'categories');
	host = `${store.slug}.localhost`;
	await platform.query(`update tenant_settings set default_locale = 'en' where tenant_id = $1`, [
		store.tenantId
	]);
	await page.setExtraHTTPHeaders({
		'x-forwarded-proto': 'http',
		'x-forwarded-for': randomUUID()
	});
});

const ready = (page: Page) => page.waitForLoadState('networkidle');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved' });

async function signIn(page: Page, role: 'staff' | 'owner' = 'owner') {
	const email = `${randomUUID()}@example.com`;
	await platform.query(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role, first_name, last_name)
		values ($1, $2, $3, now(), $4, 'Anna', 'Berg')`,
		[store.tenantId, email, await hashPassword(password), role]
	);
	await page.context().clearCookies();
	await page.goto(at(host, '/login'));
	await ready(page);
	await field(page, 'Email address').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(host, '/'));
}

async function open(page: Page, path: string) {
	await page.goto(at(host, path));
	await ready(page);
}

async function categoriesAndCodes(page: Page) {
	await open(page, '/admin/categories/new');
	await field(page, 'Name').fill('Bröd');
	await button(page, 'Save').click();
	await expect(saved(page)).toBeVisible();
	await expect(field(page, 'Address')).toHaveValue('brod');
	await expect(field(page, 'Address')).not.toBeEditable();

	await open(page, '/admin/categories');
	await button(page, 'Move up: Bröd').click();
	await expect(page.getByRole('listitem').filter({ hasText: 'Bröd' })).toBeVisible();
	await expect(button(page, 'Move up: Bröd')).toBeDisabled();
	await open(page, '/');
	await expect(page.getByRole('link', { name: 'Bröd' }).first()).toBeAttached();

	await open(page, '/admin/categories');
	await page.getByRole('link', { name: 'Bröd', exact: true }).click();
	await ready(page);
	await page.getByText('Delete', { exact: true }).click();
	await button(page, 'Yes, delete').click();
	await expect(page.getByRole('link', { name: 'Bröd', exact: true })).toHaveCount(0);

	await open(page, '/admin/promo-codes/new');
	await field(page, 'Code').fill('allt');
	await field(page, 'Discount (%)').fill('100');
	await button(page, 'Save').click();
	await expect(page.getByRole('alert')).toContainText('for free');
	await button(page, 'Yes, give 100 %').click();
	await expect(saved(page)).toBeVisible();
	await expect(page.getByRole('heading', { level: 1, name: 'ALLT' })).toBeVisible();
}

test('an owner manages categories and codes', async ({ page }) => {
	await signIn(page);
	await categoriesAndCodes(page);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('categories and codes work', async ({ page }) => {
		await signIn(page);
		await categoriesAndCodes(page);
	});
});

test('a used code can only be turned off and on', async ({ page }) => {
	await platform.query('update orders set promo_code = $2, promo_percent = 10 where id = $1', [
		store.orderId,
		'WELCOME'
	]);
	await signIn(page);
	await open(page, `/admin/promo-codes/${store.promoCodeId}`);
	await expect(button(page, 'Save')).toHaveCount(0);
	await expect(page.getByText('Delete', { exact: true })).toHaveCount(0);
	const origin = new URL(at(host, '/')).origin;
	await page.request.post(at(host, `/admin/promo-codes/${store.promoCodeId}?/remove`), {
		form: {},
		headers: { origin, accept: 'text/html' }
	});
	await button(page, 'Turn off').click();
	await expect(button(page, 'Turn on')).toBeVisible();
});

test('staff are refused, also when they send the form', async ({ page }) => {
	await signIn(page, 'staff');
	expect((await page.goto(at(host, '/admin/categories')))!.status()).toBe(403);
	const reply = await page.request.post(at(host, `/admin/promo-codes/${store.promoCodeId}?/off`), {
		form: {},
		headers: { origin: new URL(at(host, '/')).origin, accept: 'text/html' }
	});
	expect(reply.status()).toBe(403);
});

test('no sideways scroll with long names', async ({ page }) => {
	const name = 'Extraordinarilylongcategorynamewithoutspaces'.repeat(2);
	await platform.query('update categories set name = $2 where id = $1', [store.categoryId, name]);
	await signIn(page);
	for (const width of [360, 768, 1024, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		for (const path of [
			'/admin/categories',
			`/admin/categories/${store.categoryId}`,
			'/admin/promo-codes',
			`/admin/promo-codes/${store.promoCodeId}`
		]) {
			await open(page, path);
			const over = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
		}
	}
});

test('the focus stays on the button that moved or turned something', async ({ page }) => {
	await signIn(page);
	await open(page, '/admin/categories/new');
	await field(page, 'Name').fill('Bröd');
	await button(page, 'Save').click();
	await expect(saved(page)).toBeVisible();
	await open(page, '/admin/categories');
	// At the top, "Move up" is off: the focus goes to the other button.
	await button(page, 'Move up: Bröd').focus();
	await page.keyboard.press('Enter');
	await expect(button(page, 'Move down: Bröd')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(button(page, 'Move up: Bröd')).toBeFocused();

	// A code that an order has used can only be turned off and on.
	await platform.query(
		`update orders set promo_code = 'WELCOME', promo_percent = 10 where tenant_id = $1`,
		[store.tenantId]
	);
	await open(page, '/admin/promo-codes');
	await page.getByRole('link', { name: 'WELCOME' }).click();
	await button(page, 'Turn off').focus();
	await page.keyboard.press('Enter');
	await expect(button(page, 'Turn on')).toBeFocused();
});

test('a refused save after a good one asks nothing and shows the fault', async ({ page }) => {
	await signIn(page);
	await open(page, '/admin/categories/new');
	await field(page, 'Name').fill('Bröd');
	await button(page, 'Save').click();
	await expect(saved(page)).toBeVisible();
	let asked = false;
	page.on('dialog', (dialog) => {
		asked = true;
		void dialog.dismiss();
	});
	await field(page, 'Name').fill('');
	await button(page, 'Save').click();
	await expect(page.getByRole('alert')).toContainText('Name');
	expect(asked).toBe(false);
});
