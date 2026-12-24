// A product's own page: its facts, allergens, related products and what search engines are told.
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

const longName = 'Ekologisktfullkornsknäckebrödfrångården'.repeat(3);
const ingredients = `VETEMJÖL, vatten, ${'solroskärnor'.repeat(20)}, salt`;
const script = 'Gott.\n</script><script>alert(1)</script> <b>fet</b>';
const day = (offset: number) => Temporal.Now.plainDateISO('Europe/Stockholm').add({ days: offset });

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'product');
	other = await addStore(platform, 'neighbour');
	host = `${store.slug}.localhost`;
	const bread = await addCategory(platform, store, { slug: 'bread', name: 'Bröd' });
	const add = (
		slug: string,
		values: Partial<Parameters<typeof addProduct>[2]>,
		offer: { priceOre: number; from: Temporal.PlainDate; to: Temporal.PlainDate } | null = null,
		isAvailable = true
	) =>
		addProduct(
			platform,
			store,
			{ slug, categoryId: bread, ...values },
			{ priceOre: 2000, offer },
			{ isAvailable, historyFrom: day(-90).toString() }
		);

	await add('loaf', {
		name: 'Surdegslimpa',
		originCountry: 'SE',
		isOrganic: true,
		description: 'Bakad på sten.\nMed knaprig skorpa.',
		storage: 'I rumstemperatur',
		ingredients: 'RÅGMJÖL, vatten, salt',
		allergens: ['sesame', 'gluten'],
		isSingleIngredient: false
	});
	await add('plain', { name: 'Ärtbröd', allergens: [] });
	await add('napkins', { name: 'Servetter', allergens: null, vatClass: 'standard' });
	await add('offer', { name: 'Bulle' }, { priceOre: 1500, from: day(-1), to: day(5) });
	await add('gone', { name: 'Skorpor' }, null, false);
	await add('script', { name: 'Kaka', description: script });
	await add('long', { name: longName, ingredients });
	await add('draft', { name: 'Hemligt bröd', status: 'draft' });
	await add('archived', { name: 'Gammalt bröd', status: 'archived' });

	const theirs = await addCategory(platform, other, { slug: 'bread', name: 'Bröd' });
	await addProduct(platform, other, { slug: 'theirs', name: 'Grannens', categoryId: theirs });
});
test.afterAll(async () => {
	await platform.end();
});

const fact = (page: Page, label: string) =>
	page
		.getByRole('region', { name: 'Produktinformation' })
		.locator('dl > div')
		.filter({ has: page.getByRole('term').filter({ hasText: label }) })
		.getByRole('definition');
const structured = async (page: Page) =>
	JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!) as {
		name: string;
		description?: string;
		image?: string;
		offers: { price: string; availability: string; url: string; priceCurrency: string };
	};

for (const javaScriptEnabled of [true, false]) {
	test.describe(`JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, () => {
		test.use({ javaScriptEnabled });

		test('a card leads to the page, with every fact', async ({ page }) => {
			await page.goto(at(host, '/c/bread'));
			await page.getByRole('link', { name: 'Surdegslimpa' }).click();
			await expect(page).toHaveURL(at(host, '/p/loaf'));
			await expect(page).toHaveTitle(`Surdegslimpa | ${store.name}`);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('Surdegslimpa');
			const main = page.getByRole('main');
			await expect(main).toContainText('20,00\u00a0kr');
			await expect(main).toContainText('40,00\u00a0kr/kg');
			await expect(main).toContainText('Bakad på sten.');
			await expect(main).toContainText('Betala vid leverans');
			await expect(fact(page, 'Storlek')).toHaveText('500\u00a0g');
			await expect(fact(page, 'Ursprungsland')).toHaveText('Sverige');
			await expect(fact(page, 'Jämförpris')).toHaveText('40,00\u00a0kr/kg');
			await expect(fact(page, 'Ekologiskt')).toHaveText('Ja');
			await expect(fact(page, 'Förvaring')).toHaveText('I rumstemperatur');
			await expect(fact(page, 'Ingredienser')).toHaveText('RÅGMJÖL, vatten, salt');
			await expect(fact(page, 'Allergener')).toHaveText(
				'Spannmål som innehåller gluten, Sesamfrön'
			);
		});
	});
}

test('allergens: an empty list is said, nothing stated is left out', async ({ page }) => {
	await page.goto(at(host, '/p/plain'));
	await expect(fact(page, 'Allergener')).toHaveText('Innehåller inga listade allergener');
	await expect(fact(page, 'Ekologiskt')).toHaveText('Nej');
	await expect(fact(page, 'Ursprungsland')).toHaveCount(0);
	await expect(fact(page, 'Ingredienser')).toHaveCount(0);

	await page.goto(at(host, '/p/napkins'));
	await expect(fact(page, 'Storlek')).toBeVisible();
	await expect(fact(page, 'Allergener')).toHaveCount(0);
	await expect(page.getByRole('main')).not.toContainText('Innehåller inga');
});

test('an offer, and out of stock, with no way to add the product', async ({ page }) => {
	await page.goto(at(host, '/p/offer'));
	const main = page.getByRole('main');
	await expect(main.locator('s').first()).toHaveText('20,00\u00a0kr');
	await expect(main).toContainText('Spara 25 %');
	await expect(main).toContainText('lägsta priset de 30 dagarna före erbjudandet');
	expect((await structured(page)).offers).toMatchObject({
		price: '15.00',
		priceCurrency: 'SEK',
		availability: 'https://schema.org/InStock'
	});

	await page.goto(at(host, '/p/gone'));
	await expect(main.getByText('Slut i lager').first()).toBeVisible();
	// The other products on the page have their own "Add".
	await expect(main.getByRole('button', { name: /Skorpor/ })).toHaveCount(0);
	expect((await structured(page)).offers.availability).toBe('https://schema.org/OutOfStock');
});

test('what search engines and sharing services are told', async ({ page }) => {
	await page.goto(at(host, '/p/loaf'));
	const address = at(host, '/p/loaf');
	const meta = (name: string) => page.locator(`meta[property="og:${name}"]`);
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', address);
	await expect(page.locator('meta[name="description"]')).toHaveCount(1);
	await expect(page.locator('meta[name="description"]')).toHaveAttribute(
		'content',
		'Bakad på sten. Med knaprig skorpa.'
	);
	await expect(meta('title')).toHaveAttribute('content', `Surdegslimpa | ${store.name}`);
	await expect(meta('url')).toHaveAttribute('content', address);
	await expect(meta('type')).toHaveAttribute('content', 'product');
	await expect(meta('site_name')).toHaveAttribute('content', store.name);
	await expect(meta('image')).toHaveCount(0);
	expect(await structured(page)).toMatchObject({
		name: 'Surdegslimpa',
		description: 'Bakad på sten.\nMed knaprig skorpa.',
		offers: { price: '20.00', url: address }
	});
});

test('a text with </script> is shown as text and breaks nothing', async ({ page }) => {
	let dialogs = 0;
	page.on('dialog', (dialog) => {
		dialogs++;
		void dialog.dismiss();
	});
	await page.goto(at(host, '/p/script'));
	await expect(page.getByRole('main')).toContainText('</script><script>alert(1)</script> <b>fet');
	await expect(page.getByRole('main').locator('b')).toHaveCount(0);
	expect((await structured(page)).description).toBe(script);
	expect(dialogs).toBe(0);
});

test('"You may also like" has 4 others of the store, the available first', async ({ page }) => {
	await page.goto(at(host, '/p/loaf'));
	const region = page.getByRole('region', { name: 'Du kanske också gillar' });
	await expect(region.getByRole('article')).toHaveCount(4);
	const shown = await region.getByRole('heading', { level: 3 }).allInnerTexts();
	expect(shown).toEqual(['Bulle', longName, 'Kaka', 'Servetter']);
	for (const hidden of ['Surdegslimpa', 'Hemligt', 'Gammalt', 'Grannens'])
		expect(shown.join()).not.toContain(hidden);
});

test("the store's 404 for anything that is not its product", async ({ page }) => {
	for (const path of ['/p/nothing', '/p/draft', '/p/archived', '/p/theirs', '/p/%00']) {
		expect((await request(host, path)).status, path).toBe(404);
		await page.goto(at(host, path));
		await expect(page.getByRole('banner')).toContainText(store.name);
	}
	for (const path of ['/p/%FF', '/p/%', `/p/${'a'.repeat(3000)}`])
		expect((await request(host, path)).status, path).toBeLessThan(500);
});

test.describe('at 360 px', () => {
	test.use({ viewport: { width: 360, height: 740 } });

	test('nothing scrolls sideways', async ({ page }) => {
		for (const slug of ['loaf', 'long', 'script']) {
			await page.goto(at(host, `/p/${slug}`));
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth
				),
				slug
			).toBe(0);
		}
	});
});
