// The database checks the catalogue's rules itself (docs/data-model.md, Catalogue).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { addProduct } from '../../../../../tests/db/catalogue-data.ts';
import { failure, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';

let platform: pg.Pool;
let store: TestStore;
let n = 0;

beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'rules');
});
afterAll(async () => {
	await platform.end();
});

const add = (values: Record<string, unknown>) =>
	addProduct(platform, store, { categoryId: store.categoryId, slug: `p-${++n}`, ...values });
const violates = (constraint: string) => new RegExp(`violates .*constraint "${constraint}"`);

describe('an active product', () => {
	it.each([
		['food without an allergen choice', { allergens: null }, 'products_active_food_check'],
		[
			'food without ingredients that is not a single ingredient',
			{ isSingleIngredient: false, ingredients: '  ' },
			'products_active_food_check'
		],
		['no quantity', { netQuantity: null }, 'products_active_quantity_check'],
		['no unit', { netUnit: null }, 'products_active_quantity_check']
	])('is refused with %s', async (_name, values, constraint) => {
		expect(await failure(add(values))).toMatch(violates(constraint));
	});

	it('is accepted when it is not food and has no allergen choice', async () => {
		await add({ vatClass: 'standard', allergens: null, isSingleIngredient: false });
	});

	it('may lack all of them as a draft', async () => {
		await add({ status: 'draft', netQuantity: null, netUnit: null, allergens: null });
	});
});

describe('the database refuses', () => {
	it.each([
		['an unknown allergen', { allergens: ['gluten', 'kiwi'] }, 'products_allergens_check'],
		[
			'a country that is not two capitals',
			{ originCountry: 'se' },
			'products_origin_country_check'
		],
		['a slug with two hyphens', { slug: 'a--b' }, 'products_slug_check']
	])('%s', async (_name, values, constraint) => {
		expect(await failure(add(values))).toMatch(violates(constraint));
	});

	it.each(['organic', 'deals', 'Fruit', '-a'])('a category called %s', async (slug) => {
		const message = await failure(
			platform.query('insert into categories (tenant_id, slug, name) values ($1, $2, $2)', [
				store.tenantId,
				slug
			])
		);
		expect(message).toMatch(violates('categories_slug(_reserved)?_check'));
	});

	it('deleting a category with products', async () => {
		const message = await failure(
			platform.query('delete from categories where id = $1', [store.categoryId])
		);
		expect(message).toMatch(violates('products_category_fk'));
	});

	it.each([
		['a price of 0', 'price_ore = 0', 'branch_products_price_ore_check'],
		['an offer price alone', 'offer_price_ore = 50', 'branch_products_offer_complete_check'],
		[
			'an offer without an end',
			"offer_price_ore = 50, offer_from = '2026-05-01'",
			'branch_products_offer_complete_check'
		],
		[
			'an offer that ends before it starts',
			"offer_price_ore = 50, offer_from = '2026-05-02', offer_to = '2026-05-01'",
			'branch_products_offer_dates_check'
		]
	])('%s', async (_name, change, constraint) => {
		const message = await failure(
			platform.query(`update branch_products set ${change} where id = $1`, [store.branchProductId])
		);
		expect(message).toMatch(violates(constraint));
	});

	it('overlapping price history, and a period that ends where it starts', async () => {
		// The store already has a period for January 2025.
		const period = (from: string, to: string | null) =>
			platform.query(
				'insert into price_history (tenant_id, branch_product_id, price_ore, valid_from, valid_to) values ($1, $2, 100, $3, $4)',
				[store.tenantId, store.branchProductId, from, to]
			);
		const overlap = violates('price_history_no_overlap');
		expect(await failure(period('2025-01-31T23:00:00Z', '2025-03-01Z'))).toMatch(overlap);
		expect(await failure(period('2024-01-01Z', null))).toMatch(overlap);
		expect(await failure(period('2026-01-01Z', '2026-01-01Z'))).toMatch(
			violates('price_history_period_check')
		);
		// Starting exactly where the other ends is not an overlap.
		await period('2025-02-01T00:00:00Z', null);
	});
});
