// Reading the catalogue as fm_app: each store its own, only active products, prices from domain/.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createWithTenant, type TenantTx, type WithTenant } from '#lib/server/db/tenant.ts';
import { addCategory, addProduct } from '../../../../../tests/db/catalogue-data.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import {
	homeProducts,
	listCategories,
	organicProducts,
	productBySlug,
	productPage,
	productsInCategory,
	searchProducts,
	weeklyDeals,
	type Product
} from './index.ts';

const offer = {
	priceOre: 1500,
	from: Temporal.PlainDate.from('2026-05-10'),
	to: Temporal.PlainDate.from('2026-05-16')
};
const noonOn = (day: string) =>
	Temporal.PlainDate.from(day)
		.toZonedDateTime({ timeZone: 'Europe/Stockholm', plainTime: '12:00' })
		.toInstant();
const during = noonOn('2026-05-12');

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let a: TestStore;
let b: TestStore;
/** Every statement sent on the app pool, to count queries. */
const statements: string[] = [];

beforeAll(async () => {
	platform = platformPool();
	app = appPool(1);
	app.on('connect', (client) => {
		const query = client.query.bind(client) as (...args: unknown[]) => unknown;
		client.query = ((...args: unknown[]) => {
			statements.push(JSON.stringify(args[0]));
			return query(...args);
		}) as typeof client.query;
	});
	withTenant = createWithTenant(app);
	[a, b] = [await addStore(platform, 'a'), await addStore(platform, 'b')];

	// The same slugs in both stores.
	for (const store of [a, b]) {
		const fruit = await addCategory(platform, store, {
			slug: 'fruit',
			name: `Fruit of ${store.slug}`,
			sortOrder: -1
		});
		const common = { categoryId: fruit, isOrganic: true };
		await addProduct(
			platform,
			store,
			{ ...common, slug: 'apples', name: `Apples of ${store.slug}` },
			{ priceOre: 2000, offer },
			{ historyFrom: '2026-01-01' }
		);
		await addProduct(platform, store, { ...common, slug: 'pears' }, undefined, {
			isAvailable: false
		});
		// An offer without any price history: no higher price before it.
		await addProduct(platform, store, { ...common, slug: 'plums' }, { priceOre: 2000, offer });
		await addProduct(platform, store, { ...common, slug: 'draft', status: 'draft' });
		await addProduct(
			platform,
			store,
			{ ...common, slug: 'archived', status: 'archived' },
			{ priceOre: 2000, offer },
			{ historyFrom: '2026-01-01' }
		);
	}
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const asStore = <T>(store: TestStore, work: (tx: TenantTx) => Promise<T>) =>
	withTenant(store.tenantId, work);
const at = (store: TestStore, now = during) => ({ branchId: store.branchId, now });
const slugs = (products: Product[]) => products.map((product) => product.slug);

describe('two stores with the same slugs', () => {
	it('each get only their own categories and products', async () => {
		for (const store of [a, b]) {
			const seen = await asStore(store, async (tx) => ({
				categories: await listCategories(tx),
				fruit: await productsInCategory(tx, 'fruit', at(store)),
				organic: await organicProducts(tx, at(store)),
				deals: await weeklyDeals(tx, at(store)),
				apples: await productBySlug(tx, 'apples', at(store)),
				found: await searchProducts(tx, 'fruit', at(store)),
				all: await searchProducts(tx, '', at(store))
			}));
			expect(seen.categories.map((category) => category.name)).toEqual([
				`Fruit of ${store.slug}`,
				'Goods'
			]);
			const home = await asStore(store, (tx) => homeProducts(tx, at(store)));
			for (const product of Object.values(home).flat())
				expect(seen.fruit.map((p) => p.id)).toContain(product.id);
			expect(slugs(seen.fruit)).toEqual([`apples`, 'pears', 'plums']);
			expect(seen.fruit[0].name).toBe(`Apples of ${store.slug}`);
			expect(seen.organic).toEqual(seen.fruit);
			expect(seen.found).toEqual(seen.fruit);
			expect(seen.all).toEqual(seen.fruit);
			expect(slugs(seen.deals)).toEqual(['apples']);
			expect(seen.apples).toEqual(seen.fruit[0]);
		}
	});

	it("finds nothing with another store's branch", async () => {
		expect(await asStore(a, (tx) => productsInCategory(tx, 'fruit', at(b)))).toEqual([]);
	});
});

describe('the page of a product', () => {
	const read = (store: TestStore, slug: string) =>
		asStore(store, (tx) => productPage(tx, slug, at(store), 'en'));

	it('has the others of its own category and store', async () => {
		for (const store of [a, b]) {
			const found = await read(store, 'apples');
			expect(found?.product.name).toBe(`Apples of ${store.slug}`);
			// Available first; never itself, the draft or the archived one.
			expect(slugs(found!.related)).toEqual(['plums', 'pears']);
			const ours = await asStore(store, (tx) => productsInCategory(tx, 'fruit', at(store)));
			for (const other of found!.related) expect(ours.map((p) => p.id)).toContain(other.id);
		}
	});

	it('is null for another store, a draft, an archived product and odd addresses', async () => {
		expect(await asStore(a, (tx) => productPage(tx, 'apples', at(b), 'en'))).toBeNull();
		for (const slug of ['draft', 'archived', 'nothing', 'apples\u0000', '\u0000', 'Apples', ''])
			expect(await read(a, slug), JSON.stringify(slug)).toBeNull();
	});
});

describe('which products are returned', () => {
	it('never a draft or an archived product', async () => {
		await asStore(a, async (tx) => {
			for (const slug of ['draft', 'archived'])
				expect(await productBySlug(tx, slug, at(a)), slug).toBeNull();
			const all = [
				...(await productsInCategory(tx, 'fruit', at(a))),
				...(await organicProducts(tx, at(a))),
				...(await weeklyDeals(tx, at(a))),
				...Object.values(await homeProducts(tx, at(a))).flat(),
				...(await searchProducts(tx, '', at(a))),
				...(await searchProducts(tx, 'draft', at(a))),
				...(await searchProducts(tx, 'archived', at(a)))
			];
			expect(slugs(all)).not.toContain('draft');
			expect(slugs(all)).not.toContain('archived');
		});
	});

	it('one that is out of stock, as not available', async () => {
		const pears = await asStore(a, (tx) => productBySlug(tx, 'pears', at(a)));
		expect(pears?.isAvailable).toBe(false);
	});
});

describe('a product on offer', () => {
	it.each([
		['the day before the offer', '2026-05-09', 2000, 4000, null],
		['its first day', '2026-05-10', 1500, 3000, { beforeOre: 2000 }],
		['its last day', '2026-05-16', 1500, 3000, { beforeOre: 2000 }],
		['the day after', '2026-05-17', 2000, 4000, null]
	])('has the right prices on %s', async (_name, day, priceOre, perKg, shown) => {
		const apples = await asStore(a, (tx) => productBySlug(tx, 'apples', at(a, noonOn(day))));
		expect(apples).toMatchObject({
			priceOre,
			comparisonPrice: { amountOre: perKg, per: 'kg' },
			offer: shown
		});
	});

	it('is charged, but is not in "Weekly deals", without a higher price before it', async () => {
		const [plums, deals] = await asStore(a, async (tx) => [
			await productBySlug(tx, 'plums', at(a)),
			await weeklyDeals(tx, at(a))
		]);
		expect(plums).toMatchObject({ priceOre: 1500, offer: null });
		expect(slugs(deals)).not.toContain('plums');
	});
});

describe('searching', () => {
	let store: TestStore;

	beforeAll(async () => {
		store = await addStore(platform, 'search');
		const green = await addCategory(platform, store, { slug: 'green', name: 'Grönt och Ört' });
		const add = (slug: string, name: string, type: string | null = null) =>
			addProduct(platform, store, { categoryId: green, slug, name, type });
		await add('asparagus', 'Grön SPARRIS', 'Grönsak');
		await add('apples', 'Äpplen Åkerö', 'Frukt');
		await add('eel', 'Al');
		await add('percent', '100% juice');
		await add('underscore', 'a_b');
		await add('backslash', 'c\\d');
	});

	const found = async (text: string) =>
		slugs(await asStore(store, (tx) => searchProducts(tx, text, at(store)))).sort();

	it.each([
		['part of a word', 'parri', ['asparagus']],
		['either case of Å, Ä and Ö', 'ÄPPLEN åKERÖ', ['apples']],
		['lower case for upper', 'grön sparris', ['asparagus']],
		['not a for å', 'akero', []],
		['the type', 'frukt', ['apples']],
		['words from the name, type and category', 'sparris grönsak ört', ['asparagus']],
		['every word, or nothing', 'sparris frukt', []],
		['a percent sign as itself', '%', ['percent']],
		['an underscore as itself', '_', ['underscore']],
		['a backslash as itself', '\\', ['backslash']],
		['a NUL character, removed', 'fru\u0000kt', ['apples']],
		['a very long text', 'x'.repeat(100_000), []]
	])('finds by %s', async (_what, text, expected) => {
		expect(await found(text)).toEqual(expected);
	});

	it('finds every product with an empty text', async () => {
		for (const text of ['', '   ', '\u0000']) expect(await found(text)).toHaveLength(6);
	});
});

describe('the number of queries', () => {
	it('does not grow with the number of products', async () => {
		const many = await addStore(platform, 'many');
		const categoryId = await addCategory(platform, many, { slug: 'fruit', name: 'Fruit' });
		const add = (n: number) =>
			addProduct(
				platform,
				many,
				{ categoryId, slug: `fruit-${n}`, isOrganic: true },
				{ priceOre: 2000, offer },
				{ historyFrom: '2026-01-01' }
			);
		const count = async () => {
			const counts: number[] = [];
			const reads: ((tx: TenantTx) => Promise<unknown>)[] = [
				(tx: TenantTx) => productsInCategory(tx, 'fruit', at(many)),
				(tx: TenantTx) => organicProducts(tx, at(many)),
				(tx: TenantTx) => weeklyDeals(tx, at(many)),
				(tx: TenantTx) => homeProducts(tx, at(many)),
				(tx: TenantTx) => searchProducts(tx, 'fruit', at(many)),
				(tx: TenantTx) => productPage(tx, 'fruit-1', at(many), 'sv')
			];
			for (const read of reads) {
				statements.length = 0;
				await asStore(many, read);
				counts.push(statements.length);
			}
			return counts;
		};

		for (let n = 1; n <= 5; n++) await add(n);
		const withFive = await count();
		for (let n = 6; n <= 50; n++) await add(n);
		expect(await count()).toEqual(withFive);
		// begin, set the store, products, price history, commit.
		// The product's page reads the product and then its category.
		expect(withFive).toEqual([5, 5, 5, 5, 5, 7]);
		expect(await asStore(many, (tx) => weeklyDeals(tx, at(many)))).toHaveLength(50);
	});
});
