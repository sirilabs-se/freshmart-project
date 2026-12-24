// The home and category pages: products, filters in the address, sorting and "show more".
import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import type pg from 'pg';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';

let platform: pg.Pool;
let store: TestStore;
let host: string;

const longName = 'Ekologiskaäppelsorterfrångården'.repeat(3);

const day = (offset: number) => Temporal.Now.plainDateISO('Europe/Stockholm').add({ days: offset });

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'list');
	host = `${store.slug}.localhost`;
	const fruit = await addCategory(platform, store, { slug: 'fruit', name: 'Frukt' });
	await addCategory(platform, store, { slug: 'empty', name: 'Tomt' });
	const add = (
		slug: string,
		values: Partial<Parameters<typeof addProduct>[2]>,
		priceOre = 2000,
		offer: { priceOre: number; from: number; to: number } | null = null
	) =>
		addProduct(
			platform,
			store,
			{ slug, categoryId: fruit, type: 'Frukt', ...values },
			{
				priceOre,
				offer: offer && { priceOre: offer.priceOre, from: day(offer.from), to: day(offer.to) }
			},
			{ historyFrom: day(-90).toString() }
		);

	await add('apple', { name: 'Äpple', originCountry: 'SE', isFeatured: true }, 3000);
	await add('orange', { name: 'Öring', type: 'Fisk' }, 9000);
	await add('banana', { name: 'Banan', isOrganic: true }, 2000, {
		priceOre: 1500,
		from: -1,
		to: 5
	});
	await add('ended', { name: 'Citron' }, 2000, { priceOre: 1000, from: -20, to: -10 });
	await add('long', { name: longName, netUnit: 'ml', netQuantity: 1500 }, 4000);
	await add('gone', { name: 'Druva' }, 2500);
	await platform.query(
		`update branch_products set is_available = false where product_id =
			(select id from products where tenant_id = $1 and slug = 'gone')`,
		[store.tenantId]
	);
	await add('draft', { name: 'Hemlig', status: 'draft' });
	await add('archived', { name: 'Gammal', status: 'archived' });
	for (let n = 10; n < 40; n++) await add(`fill-${n}`, { name: `Melon ${n}` }, 5000);
});
test.afterAll(async () => {
	await platform.end();
});

const list = (page: Page) => page.getByRole('region', { name: 'Produkter' });
const names = (page: Page) => list(page).getByRole('article').getByRole('heading').allInnerTexts();
const count = (page: Page) => list(page).getByRole('status');
const overflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('a category shows 24 products, sorted the Swedish way', async ({ page }) => {
	await page.goto(at(host, '/c/fruit'));
	await expect(page).toHaveTitle(`Frukt | ${store.name}`);
	await expect(count(page)).toHaveText('36 produkter');
	const shown = await names(page);
	expect(shown).toHaveLength(24);
	expect(shown.slice(0, 3)).toEqual(['Banan', 'Citron', 'Druva']);
	const html = await page.content();
	for (const hidden of ['Hemlig', 'Gammal', 'Öring']) expect(html).not.toContain(`>${hidden}<`);

	await page.goto(at(host, '/c/fruit?show=48'));
	expect((await names(page)).slice(-2)).toEqual(['Äpple', 'Öring']);
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', at(host, '/c/fruit'));
});

test('an offer shows the earlier price and why; an ended one shows neither', async ({ page }) => {
	await page.goto(at(host, '/c/fruit'));
	const offer = page.getByRole('article').filter({ hasText: 'Banan' });
	await expect(offer).toContainText('15,00\u00a0kr');
	await expect(offer.locator('s')).toHaveText('20,00\u00a0kr');
	await expect(offer).toContainText('lägsta priset de 30 dagarna före erbjudandet');
	await expect(offer).toContainText('Spara 25 %');

	const ended = page.getByRole('article').filter({ hasText: 'Citron' });
	await expect(ended).toContainText('20,00\u00a0kr');
	await expect(ended.locator('s')).toHaveCount(0);
	await expect(ended).not.toContainText('erbjudandet');

	await expect(page.getByRole('article').filter({ hasText: 'Druva' })).toContainText(
		'Slut i lager'
	);
});

test('a shared address shows the same list, and wrong values are ignored', async ({ page }) => {
	await page.goto(at(host, '/c/fruit?type=Frukt&swedish=1&max=50&sort=price-desc'));
	expect(await names(page)).toEqual(['Äpple']);
	await expect(page.getByRole('checkbox', { name: 'Från Sverige' })).toBeChecked();

	const response = await page.goto(at(host, '/c/fruit?type=Nope&max=abc&sort=popular&show=-1'));
	expect(response?.status()).toBe(200);
	await expect(count(page)).toHaveText('36 produkter');
});

test('unknown and empty categories', async ({ page }) => {
	expect((await request(host, '/c/nothing')).status).toBe(404);
	await page.goto(at(host, '/c/empty'));
	await expect(page.getByText('Här finns inga produkter än.')).toBeVisible();
});

test('the collections leave out their own filter', async ({ page }) => {
	await page.goto(at(host, '/c/organic'));
	expect(await names(page)).toEqual(['Banan']);
	await expect(page.getByRole('checkbox', { name: 'Ekologiskt' })).toHaveCount(0);
	await page.goto(at(host, '/c/deals'));
	expect(await names(page)).toEqual(['Banan']);
	await expect(page.getByRole('checkbox', { name: 'Erbjudanden' })).toHaveCount(0);
});

test('filters, chips and "show more" work with the keyboard and keep the focus', async ({
	page
}) => {
	const problems: string[] = [];
	page.on('console', (message) => {
		if (['error', 'warning'].includes(message.type())) problems.push(message.text());
	});
	await page.goto(at(host, '/c/fruit'));
	await page.waitForLoadState('networkidle');
	await page.evaluate(() => Object.assign(window, { samePage: true }));

	const swedish = page.getByRole('checkbox', { name: 'Från Sverige' });
	await swedish.focus();
	await page.keyboard.press('Space');
	await expect(page).toHaveURL(at(host, '/c/fruit?swedish=1'));
	await expect(count(page)).toHaveText('1 produkt');
	await expect(swedish).toBeFocused();

	const organic = page.getByRole('checkbox', { name: 'Ekologiskt' });
	await organic.focus();
	await page.keyboard.press('Space');
	await expect(count(page)).toHaveText('0 produkter');
	await expect(page.getByText('Inga produkter matchar filtren')).toBeVisible();

	// The back button undoes the last filter.
	await page.goBack();
	await expect(count(page)).toHaveText('1 produkt');
	await expect(organic).not.toBeChecked();
	await organic.check();
	await expect(page).toHaveURL(at(host, '/c/fruit?organic=1&swedish=1'));

	await page.getByRole('link', { name: 'Ta bort filtret: Från Sverige' }).focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(at(host, '/c/fruit?organic=1'));
	await expect(page.getByRole('link', { name: 'Ta bort filtret: Ekologiskt' })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(at(host, '/c/fruit'));
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

	await organic.check();
	await page.getByRole('link', { name: 'Rensa alla' }).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
	await expect(organic).not.toBeChecked();

	await page.getByRole('combobox', { name: 'Sortera produkter' }).selectOption('price');
	await expect(page).toHaveURL(at(host, '/c/fruit?sort=price'));
	await expect(list(page).getByRole('article').first()).toContainText('Banan');

	await page.getByRole('link', { name: 'Visa fler produkter' }).focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(at(host, '/c/fruit?sort=price&show=48'));
	await expect(list(page).getByRole('article')).toHaveCount(36);
	await expect(list(page).getByRole('article').nth(24).getByRole('link')).toBeFocused();

	expect(await page.evaluate(() => 'samePage' in window)).toBe(true);
	expect(problems).toEqual([]);
});

test('slider changes in a row are one step back', async ({ page }) => {
	await page.goto(at(host, '/c/fruit'));
	await page.waitForLoadState('networkidle');
	await page.getByRole('checkbox', { name: 'Från Sverige' }).check();
	await expect(page).toHaveURL(at(host, '/c/fruit?swedish=1'));
	const steps = () => page.evaluate(() => history.length);
	const before = await steps();

	const slider = page.getByRole('slider', { name: 'Högsta pris' });
	await slider.focus();
	for (let max = 89; max >= 82; max--) {
		await page.keyboard.press('ArrowLeft');
		await expect(page).toHaveURL(at(host, `/c/fruit?swedish=1&max=${max}`));
	}
	expect(await steps()).toBe(before + 1);
	await expect(slider).toBeFocused();

	await page.goBack();
	await expect(page).toHaveURL(at(host, '/c/fruit?swedish=1'));
	await expect(slider).toHaveValue('90');

	// Another filter in between: the slider then makes a step of its own.
	await slider.focus();
	await page.keyboard.press('ArrowLeft');
	await expect(page).toHaveURL(at(host, '/c/fruit?swedish=1&max=89'));
	await page.getByRole('checkbox', { name: 'Ekologiskt' }).check();
	await expect(page).toHaveURL(at(host, '/c/fruit?organic=1&swedish=1&max=89'));
	await slider.focus();
	await page.keyboard.press('ArrowLeft');
	await expect(page).toHaveURL(at(host, '/c/fruit?organic=1&swedish=1&max=88'));
	await page.goBack();
	await expect(page).toHaveURL(at(host, '/c/fruit?organic=1&swedish=1&max=89'));
});

test('no file that is sent to the browser contains Zod', () => {
	const files = readdirSync('build/client', { recursive: true, encoding: 'utf8' }).filter((file) =>
		file.endsWith('.js')
	);
	expect(files.length).toBeGreaterThan(0);
	for (const file of files)
		expect(readFileSync(`build/client/${file}`, 'utf8').includes('_zod'), file).toBe(false);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the filter form and "show more" work', async ({ page }) => {
		await page.goto(at(host, '/c/fruit'));
		await page.getByRole('checkbox', { name: 'Från Sverige' }).check();
		await page.getByRole('spinbutton', { name: 'Högsta pris' }).fill('50');
		await page.getByRole('combobox', { name: 'Sortera produkter' }).selectOption('price');
		await page.getByRole('button', { name: 'Visa produkter' }).click();
		await expect(count(page)).toHaveText('1 produkt');
		expect(await names(page)).toEqual(['Äpple']);
		await page.getByRole('link', { name: 'Rensa alla' }).click();

		await page.getByRole('link', { name: 'Visa fler produkter' }).click();
		await expect(list(page).getByRole('article')).toHaveCount(36);
		expect(page.url()).toContain('show=48#product-25');
	});
});

test.describe('at 360 px', () => {
	test.use({ viewport: { width: 360, height: 740 } });

	test('the filters are in a panel, and nothing scrolls sideways', async ({ page }) => {
		for (const path of ['/', '/c/fruit', '/c/fruit?show=48', '/c/empty']) {
			await page.goto(at(host, path));
			expect(await overflow(page), path).toBe(0);
		}
		await page.goto(at(host, '/c/fruit'));
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('checkbox', { name: 'Ekologiskt' })).toBeHidden();
		const open = page.getByRole('button', { name: 'Filter', exact: true });
		await open.click();
		const panel = page.getByRole('dialog', { name: 'Filter' });
		await panel.getByRole('checkbox', { name: 'Ekologiskt' }).check();
		await expect(panel.getByRole('button', { name: 'Visa 1 produkt' })).toBeVisible();
		await panel.getByRole('button', { name: 'Visa 1 produkt' }).click();
		await expect(panel).toBeHidden();
		expect(await overflow(page)).toBe(0);
	});
});
