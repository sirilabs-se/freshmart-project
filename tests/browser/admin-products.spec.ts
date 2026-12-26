// Products in the admin, against the built app (ADM-4, CAT-5, CAT-6).
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at } from './http.ts';

const password = 'Abcdef1!';

let platform: pg.Pool;
let store: TestStore;
let host: string;
let category: string;
let product: string;
let slug: string;

test.beforeAll(() => {
	platform = platformPool();
});
test.afterAll(async () => {
	await platform.end();
});

test.beforeEach(async ({ page }) => {
	store = await addStore(platform, 'products');
	host = `${store.slug}.localhost`;
	await platform.query(`update tenant_settings set default_locale = 'en' where tenant_id = $1`, [
		store.tenantId
	]);
	category = await addCategory(platform, store, { slug: 'pantry', name: 'Pantry' });
	slug = 'oat-flakes';
	({ productId: product } = await addProduct(
		platform,
		store,
		{ slug, name: 'Oat flakes', categoryId: category },
		{ priceOre: 2000, offer: null },
		{ historyFrom: '2026-01-01' }
	));
	await page.setExtraHTTPHeaders({
		'x-forwarded-proto': 'http',
		'x-forwarded-for': randomUUID()
	});
});

const ready = (page: Page) => page.waitForLoadState('networkidle');
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const inStock = (page: Page) => page.getByRole('switch', { name: 'In stock: Oat flakes' });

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

async function fillNew(page: Page, name: string) {
	await field(page, 'Name').fill(name);
	await page.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Pantry' });
	await field(page, 'Quantity').fill('1000');
	await page.getByRole('combobox', { name: 'Unit' }).selectOption('g');
	await page.getByRole('checkbox', { name: 'Single ingredient' }).check();
	await page.getByRole('checkbox', { name: 'Contains none of these' }).check();
	await field(page, 'Price (SEK)').fill('39,90');
}

const photo = async () => ({
	name: 'photo.jpg',
	mimeType: 'image/jpeg',
	buffer: await sharp({
		create: { width: 900, height: 900, channels: 3, background: '#cc3322' }
	})
		.jpeg()
		.toBuffer()
});
const fileField = (page: Page) => page.getByLabel(/^(Choose a|Replace the) picture$/);

const count = async () =>
	(
		await platform.query<{ n: string }>('select count(*) as n from products where tenant_id = $1', [
			store.tenantId
		])
	).rows[0].n;

test('an owner adds, publishes, changes and archives a product', async ({ page }) => {
	await signIn(page);
	await open(page, '/admin/products');
	await page.getByRole('link', { name: 'New product' }).click();
	await ready(page);
	await fillNew(page, 'Äpple Ö');
	await expect(field(page, 'Address')).toHaveValue('apple-o');
	await expect(page.getByText('Comparison price: 39.90 SEK/kg')).toBeVisible();
	await fileField(page).setInputFiles(await photo());
	await expect(page.getByRole('img', { name: 'The chosen picture, not saved yet' })).toBeVisible();
	await button(page, 'Publish').dblclick();
	await expect(page.getByRole('status').filter({ hasText: 'Published' })).toBeVisible();
	await expect(field(page, 'Address')).not.toBeEditable();

	await field(page, 'Price (SEK)').fill('42.50');
	await button(page, 'Save').click();
	await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
	await open(page, '/p/apple-o');
	await expect(page.getByText('42.50').first()).toBeVisible();

	await open(page, '/admin/products?q=%C3%A4pple');
	await page.getByRole('link', { name: 'Äpple Ö' }).click();
	await ready(page);
	await page.getByText('Archive', { exact: true }).click();
	await button(page, 'Yes, archive').click();
	await expect(button(page, 'Restore')).toBeVisible();
	const reply = await page.goto(at(host, '/p/apple-o'));
	expect(reply?.status()).toBe(404);
});

test('a failed save keeps the text, and leaving asks first', async ({ page, context }) => {
	await signIn(page);
	await open(page, `/admin/products/${product}`);
	const long = 'x'.repeat(5000);
	await field(page, 'Description').fill(long);
	await button(page, 'Save').click();
	await expect(page.getByRole('alert')).toContainText('Description: The text is too long.');
	await expect(field(page, 'Description')).toHaveValue(long);

	await context.setOffline(true);
	await button(page, 'Save').click();
	await expect(page.getByRole('alert').filter({ hasText: 'Check the connection' })).toBeVisible();
	await context.setOffline(false);
	await expect(field(page, 'Description')).toHaveValue(long);

	await context.clearCookies();
	await button(page, 'Save').click();
	await expect(page.getByRole('alert').filter({ hasText: 'You are signed out' })).toBeVisible();
	await expect(field(page, 'Description')).toHaveValue(long);

	page.once('dialog', (dialog) => void dialog.dismiss());
	await page.getByRole('link', { name: 'Products' }).first().click();
	await expect(field(page, 'Description')).toHaveValue(long);
});

test('someone else’s change is told, and the typed text stays', async ({ page }) => {
	await signIn(page);
	await open(page, `/admin/products/${product}`);
	await platform.query('update products set version = version + 1 where id = $1', [product]);
	await field(page, 'Name').fill('My name');
	await button(page, 'Save').click();
	await expect(page.getByRole('alert')).toContainText('Someone else changed the product');
	await expect(field(page, 'Name')).toHaveValue('My name');
});

test('the switch keeps the keyboard focus', async ({ page }) => {
	await signIn(page);
	await open(page, '/admin/products');
	await inStock(page).focus();
	for (const checked of ['false', 'true']) {
		await page.keyboard.press('Space');
		await expect(inStock(page)).toHaveAttribute('aria-checked', checked);
		await expect(inStock(page)).toBeFocused();
	}
});

test('staff can use the switch and nothing else', async ({ page }) => {
	await signIn(page, 'staff');
	await open(page, '/admin/products');
	await expect(page.getByRole('link', { name: 'Oat flakes' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'New product' })).toHaveCount(0);
	await inStock(page).click();
	await expect(inStock(page)).toHaveAttribute('aria-checked', 'false');
	await open(page, `/p/${slug}`);
	await expect(page.getByText('Out of stock').first()).toBeVisible();

	const direct = await page.request.post(at(host, `/admin/products/${product}?/archive`), {
		form: { version: '1' },
		headers: { origin: new URL(at(host, '/')).origin, accept: 'text/html' }
	});
	expect(direct.status()).toBe(403);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the list, the form, publishing and the switch work', async ({ page }) => {
		await signIn(page);
		await page.goto(at(host, '/admin/products/new'));
		await button(page, 'Publish').click();
		await expect(page.getByRole('alert')).toContainText('Name: Fill in this.');

		await fillNew(page, 'Rye flour');
		await fileField(page).setInputFiles(await photo());
		await button(page, 'Publish').click();
		await expect(heading(page, 'Rye flour')).toBeVisible();
		await expect(field(page, 'Address')).toHaveValue('rye-flour');
		expect(await count()).toBe('3');

		await page.goto(at(host, '/admin/products'));
		await field(page, 'Search by name').or(page.getByRole('searchbox')).first().fill('oat fl');
		await button(page, 'Show').click();
		await inStock(page).click();
		await expect(inStock(page)).toHaveAttribute('aria-checked', 'false');
		await expect(page.getByRole('searchbox')).toHaveValue('oat fl');

		await page.getByRole('link', { name: 'Oat flakes' }).click();
		await page.getByText('Archive', { exact: true }).click();
		await button(page, 'Yes, archive').click();
		await expect(button(page, 'Restore')).toBeVisible();
	});
});

test('no sideways scroll with long names', async ({ page }) => {
	const name = 'Extraordinarilylongproductnamewithoutspaces'.repeat(2);
	await platform.query('update products set name = $2 where id = $1', [product, name]);
	await signIn(page);
	for (const width of [360, 768, 1024, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		for (const path of ['/admin/products', `/admin/products/${product}`]) {
			await open(page, path);
			const over = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
		}
	}
});

test('a picture is uploaded, shown in the shop, replaced and removed', async ({ page }) => {
	await signIn(page);
	await open(page, `/admin/products/${product}`);
	const current = page.getByRole('img', { name: 'The picture now' });
	await expect(page.getByText('This published product has no picture.')).toBeVisible();

	await fileField(page).setInputFiles({
		name: 'drawing.jpg',
		mimeType: 'image/jpeg',
		buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')
	});
	await button(page, 'Save').click();
	await expect(page.getByRole('alert')).toContainText('SVG is not accepted');

	await fileField(page).setInputFiles(await photo());
	await button(page, 'Save').click();
	await expect(current).toBeVisible();
	const first = (await current.getAttribute('src'))!;
	expect(first).toMatch(/^\/media\/[0-9a-f]{32}-400\.webp$/);

	const reply = await page.request.get(at(host, first));
	expect(reply.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
	const other = await addStore(platform, 'other');
	expect((await page.request.get(at(`${other.slug}.localhost`, first))).status()).toBe(404);

	await open(page, `/p/${slug}`);
	await expect(page.locator(`img[src="${first.replace('-400', '-1200')}"]`).first()).toBeVisible();

	await open(page, `/admin/products/${product}`);
	await fileField(page).setInputFiles(await photo());
	await button(page, 'Save').click();
	await expect(current).not.toHaveAttribute('src', first);
	await expect(page.getByRole('checkbox', { name: 'Remove the picture' })).toHaveCount(0);

	await page.getByText('Archive', { exact: true }).click();
	await button(page, 'Yes, archive').click();
	await page.getByRole('checkbox', { name: 'Remove the picture' }).check();
	await button(page, 'Save').click();
	await expect(current).toHaveCount(0);
});

test('a file that is too large is refused before it is sent', async ({ page }) => {
	await signIn(page);
	await open(page, `/admin/products/${product}`);
	await fileField(page).setInputFiles({
		name: 'big.jpg',
		mimeType: 'image/jpeg',
		buffer: Buffer.alloc(11 * 1024 * 1024)
	});
	await expect(page.getByRole('alert')).toContainText('over 10 MB');
	const origin = new URL(at(host, '/')).origin;
	const long = await page.request.post(at(host, '/cart'), {
		form: { text: 'x'.repeat(600 * 1024) },
		headers: { origin }
	});
	expect(long.status()).toBe(413);
	// In the store's language, though the store is not looked up before the body is checked.
	expect(await long.text()).toContain('lang="en"');
});

for (const javaScriptEnabled of [true, false]) {
	test.describe(`import ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
		test.use({ javaScriptEnabled });

		test('a file is previewed and imported', async ({ page }) => {
			await signIn(page);
			await page.goto(at(host, '/admin/products/import'));
			if (javaScriptEnabled) await ready(page);
			const template = await page.request.get(at(host, '/admin/products/import/template'));
			expect(await template.text()).toContain('slug');
			await page.getByLabel('CSV file').setInputFiles({
				name: 'products.csv',
				mimeType: 'text/csv',
				buffer: Buffer.from(
					'slug;name;category;price\nbarley;<script>Barley</script>;pantry;12,50\nbad;;pantry;1\n'
				)
			});
			await button(page, 'Preview').click();
			await expect(page.getByText('New: 1. Changed: 0.')).toBeVisible();
			await expect(page.getByText('Row 3, name: Fill in this.')).toBeVisible();
			expect(await count()).toBe('2');
			await button(page, 'Import the good rows').click();
			await expect(page.getByRole('status').filter({ hasText: 'Added: 1.' })).toBeVisible();
			expect(await count()).toBe('3');
			await page.goto(at(host, '/admin/products?q=script'));
			await expect(page.getByRole('link', { name: '<script>Barley</script>' })).toBeVisible();
			for (const width of [360, 768, 1024, 1280]) {
				await page.setViewportSize({ width, height: 800 });
				await page.goto(at(host, '/admin/products/import'));
				const over = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth
				);
				expect(over, `at ${width}`).toBeLessThanOrEqual(0);
			}
		});
	});
}
