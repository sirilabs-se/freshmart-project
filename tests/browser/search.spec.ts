// The search field in the header, its suggestions and the page /search.
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';

let platform: pg.Pool;
let store: TestStore;
let other: TestStore;
let host: string;

const longName = 'Sparrisknippefrångården'.repeat(3);
const markup = '<img src=x onerror=alert(1)>';

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'search');
	other = await addStore(platform, 'other');
	host = `${store.slug}.localhost`;
	const add = async (
		where: TestStore,
		categoryId: string,
		slug: string,
		values: Partial<Parameters<typeof addProduct>[2]>,
		priceOre = 2000,
		isAvailable = true
	) =>
		addProduct(
			platform,
			where,
			{ slug, categoryId, ...values },
			{ priceOre, offer: null },
			{ isAvailable }
		);

	const green = await addCategory(platform, store, { slug: 'green', name: 'Grönt' });
	await add(store, green, 'soup', { name: 'Sparrissoppa', originCountry: 'SE' }, 3000);
	await add(store, green, 'green', { name: 'Grön sparris' }, 4000, false);
	await add(store, green, 'mix', { name: 'Ärtsparris' }, 1000);
	await add(store, green, 'long', { name: longName }, 5000);
	await add(store, green, 'draft', { name: 'Sparris hemlig', status: 'draft' });
	await add(store, green, 'archived', { name: 'Sparris gammal', status: 'archived' });
	for (let n = 10; n < 40; n++) await add(store, green, `melon-${n}`, { name: `Melon ${n}` });

	const theirs = await addCategory(platform, other, { slug: 'green', name: 'Grönt' });
	await add(other, theirs, 'theirs', { name: 'Sparris grannens' });
});
test.afterAll(async () => {
	await platform.end();
});

const field = (page: Page) => page.getByRole('combobox', { name: 'Sök bland matvarorna' });
const list = (page: Page) => page.getByRole('region', { name: 'Produkter' });
const names = (page: Page) => list(page).getByRole('article').getByRole('heading').allInnerTexts();
const count = (page: Page) => list(page).getByRole('status');
const suggestions = (page: Page) => page.getByRole('listbox', { name: 'Förslag' });
const overflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const open = async (page: Page, path = '/') => {
	await page.goto(at(host, path));
	await page.waitForLoadState('networkidle');
};

test('searching from the header, best match first', async ({ page }) => {
	await open(page);
	await field(page).fill('sparris');
	await field(page).press('Enter');
	await expect(page).toHaveURL(at(host, '/search?q=sparris'));
	await expect(page).toHaveTitle(`Sökresultat för ”sparris” | ${store.name}`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sökresultat för ”sparris”');
	expect(await names(page)).toEqual(['Grön sparris', longName, 'Sparrissoppa', 'Ärtsparris']);
	await expect(field(page)).toHaveValue('sparris');
	await expect(suggestions(page)).toBeHidden();
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test("never another store's products, a draft or an archived one", async ({ page }) => {
	await open(page, '/search?q=sparris');
	await expect(count(page)).toHaveText('4 produkter');
	const reply = await request(host, '/search/suggestions?q=sparris');
	for (const hidden of ['hemlig', 'gammal', 'grannens']) {
		expect(await page.content()).not.toContain(hidden);
		expect(reply.body).not.toContain(hidden);
	}
	expect(JSON.parse(reply.body)).toMatchObject({
		products: [{ name: 'Grön sparris' }, {}, {}, {}]
	});
});

test('filters, sorting and "show more" keep the text, and the address can be shared', async ({
	page
}) => {
	await open(page, '/search?q=melon');
	await expect(count(page)).toHaveText('30 produkter');
	await page.getByRole('link', { name: 'Visa fler produkter' }).click();
	await expect(page).toHaveURL(at(host, '/search?q=melon&show=48'));
	await expect(list(page).getByRole('article')).toHaveCount(30);

	await open(page, '/search?q=sparris');
	await page.getByRole('checkbox', { name: 'Från Sverige' }).check();
	await expect(page).toHaveURL(at(host, '/search?q=sparris&swedish=1'));
	await page.getByRole('link', { name: 'Ta bort filtret: Från Sverige' }).click();
	await expect(page).toHaveURL(at(host, '/search?q=sparris'));
	const sort = page.getByRole('combobox', { name: 'Sortera produkter' });
	await expect(sort).toHaveValue('match');
	await sort.selectOption('price');
	await expect(page).toHaveURL(at(host, '/search?q=sparris&sort=price'));

	await page.goto(at(host, '/search?q=sparris&sort=price'));
	expect(await names(page)).toEqual(['Ärtsparris', 'Sparrissoppa', 'Grön sparris', longName]);
});

test('nothing found, and no text', async ({ page }) => {
	await open(page, '/search?q=zebra');
	await expect(page.getByText('Inget hittades för ”zebra”')).toBeVisible();
	await page
		.getByRole('main')
		.getByRole('link', { name: 'Goods' })
		.or(page.getByRole('main').getByRole('link', { name: 'Grönt' }))
		.first()
		.click();
	await expect(page).toHaveURL(/\/c\//);

	for (const path of ['/search', '/search?q=', '/search?q=%00', '/search?q=%FF&max=x']) {
		const response = await page.goto(at(host, path));
		expect(response?.status(), path).toBe(200);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Alla varor|Sökresultat/);
	}
	const long = await page.goto(at(host, `/search?q=${'a'.repeat(5000)}`));
	expect(long?.status()).toBe(200);
});

test('markup in the text is shown as text', async ({ page }) => {
	let dialogs = 0;
	page.on('dialog', (dialog) => {
		dialogs++;
		void dialog.dismiss();
	});
	await open(page, `/search?q=${encodeURIComponent(markup)}`);
	await expect(page).toHaveTitle(`Sökresultat för ”${markup}” | ${store.name}`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Sökresultat för ”${markup}”`);
	await expect(field(page)).toHaveValue(markup);
	await expect(page.locator('img[src="x"]')).toHaveCount(0);
	expect(dialogs).toBe(0);
});

test('suggestions work with the keyboard only', async ({ page }) => {
	const asked: string[] = [];
	page.on('request', (sent) => {
		if (sent.url().includes('/suggestions')) asked.push(new URL(sent.url()).search);
	});
	await open(page);
	await field(page).focus();
	await page.keyboard.type('g');
	await page.waitForTimeout(400);
	expect(asked).toEqual([]);

	await page.keyboard.type('rön', { delay: 30 });
	const options = suggestions(page).getByRole('option');
	// The category and 5 products: every product in "Grönt" matches, the best match first.
	await expect(options).toHaveCount(6);
	expect(asked).toEqual(['?q=gr%C3%B6n']);
	await expect(options.first()).toContainText('Allt inom Grönt');
	await expect(options.nth(1)).toContainText('Grön sparris');
	await expect(options.nth(1)).toContainText('500 g, Slut i lager');
	await expect(page.getByRole('banner').getByRole('status')).toHaveText('6 förslag');

	await page.keyboard.press('ArrowUp');
	await expect(options.last()).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('ArrowDown');
	await expect(options.first()).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('ArrowDown');
	await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('ArrowUp');
	await expect(options.first()).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('Escape');
	await expect(suggestions(page)).toBeHidden();
	await expect(field(page)).toHaveValue('grön');
	await page.keyboard.press('ArrowDown');
	await expect(suggestions(page)).toBeVisible();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(at(host, '/c/green'));
	await expect(suggestions(page)).toBeHidden();
});

test('a slow, old answer never replaces a newer one, and a failure leaves the search', async ({
	page
}) => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/search/suggestions?q=melon%201', async (route) => {
		await held;
		await route.continue().catch(() => {});
	});
	await page.route('**/search/suggestions?q=sparris', (route) => route.abort());
	await open(page);

	const asked = page.waitForRequest('**/suggestions?q=melon%201');
	await field(page).fill('melon 1');
	await asked;
	await field(page).fill('melon 2');
	const options = suggestions(page).getByRole('option');
	await expect(options.first()).toContainText('Melon 20');
	release();
	await page.waitForTimeout(400);
	await expect(options.first()).toContainText('Melon 20');

	await field(page).fill('sparris');
	await expect(suggestions(page)).toBeHidden();
	await field(page).press('Enter');
	await expect(page).toHaveURL(at(host, '/search?q=sparris'));
});

test('text typed before the JavaScript is ready stays', async ({ page }) => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.js', async (route) => {
		await held;
		await route.continue();
	});
	await page.goto(at(host), { waitUntil: 'commit' });
	const input = page.locator('input[name="q"]');
	await input.fill('apples');
	await expect(page.getByRole('combobox', { name: 'Sök bland matvarorna' })).toHaveCount(0);
	release();
	await expect(field(page)).toBeVisible();
	await page.waitForLoadState('networkidle');
	await expect(field(page)).toHaveValue('apples');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the field searches, and the filters keep the text', async ({ page }) => {
		await page.goto(at(host));
		const search = page.getByRole('searchbox', { name: 'Sök bland matvarorna' });
		await search.press('Enter');
		await expect(page).toHaveURL(at(host));
		await search.fill('melon');
		await search.press('Enter');
		await expect(count(page)).toHaveText('30 produkter');
		await page.getByRole('link', { name: 'Visa fler produkter' }).click();
		await expect(list(page).getByRole('article')).toHaveCount(30);

		await search.fill('sparris');
		await search.press('Enter');
		await page.getByRole('checkbox', { name: 'Från Sverige' }).check();
		await page.getByRole('button', { name: 'Visa produkter' }).click();
		expect(await names(page)).toEqual(['Sparrissoppa']);
		expect(new URL(page.url()).searchParams.get('q')).toBe('sparris');
		await expect(search).toHaveValue('sparris');
	});
});

test.describe('at 360 px', () => {
	test.use({ viewport: { width: 360, height: 740 } });

	test('nothing scrolls sideways or covers the field', async ({ page }) => {
		for (const q of ['sparris', 'å'.repeat(100)]) {
			await open(page, `/search?q=${encodeURIComponent(q)}`);
			expect(await overflow(page), q).toBe(0);
		}
		await open(page);
		await field(page).fill('sparris');
		await expect(suggestions(page)).toBeVisible();
		expect(await overflow(page)).toBe(0);
		const input = (await field(page).boundingBox())!;
		const below = (await suggestions(page).boundingBox())!;
		expect(below.y).toBeGreaterThanOrEqual(input.y + input.height);
	});
});
