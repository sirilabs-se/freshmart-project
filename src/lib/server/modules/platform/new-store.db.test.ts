// A new store (TEN-1): everything or nothing, one for each slug, and only for a platform admin.
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { addStartingCategories } from '#lib/server/modules/catalogue/index.ts';
import { createStoreRows, forgetMissingStores } from '#lib/server/modules/tenancy/index.ts';
import { createWithPlatform } from '#lib/server/db/with-platform.ts';
import { platformPool } from '../../../../../tests/db/connections.ts';
import { createStoreMaker, type NewStore } from './new-store.ts';

// The modules' own pool is not used: everything runs in the transaction given here.
vi.mock('$app/env/private', () => ({}));

const admin = { adminId: randomUUID() };
let platform: pg.Pool;
let withPlatform: ReturnType<typeof createWithPlatform>;

beforeAll(() => {
	platform = platformPool();
	withPlatform = createWithPlatform(drizzle(platform));
});
afterAll(async () => {
	await platform.end();
});

const newStore = (given: Partial<NewStore> = {}): NewStore => ({
	id: randomUUID(),
	name: 'New Shop',
	slug: `new-${randomUUID().slice(0, 8)}`,
	locale: 'sv',
	...given
});

async function rowsOf(store: NewStore) {
	const count = async (table: string, column = 'tenant_id') =>
		(
			await platform.query<{ n: number }>(
				`select count(*)::int as n from ${table} where ${column} = $1`,
				[store.id]
			)
		).rows[0].n;
	return {
		tenants: await count('tenants', 'id'),
		settings: await count('tenant_settings'),
		branches: await count('branches'),
		categories: await count('categories'),
		areas: await count('delivery_areas'),
		pages: await count('content_pages'),
		accounts: await count('accounts')
	};
}
const nothing = {
	tenants: 0,
	settings: 0,
	branches: 0,
	categories: 0,
	areas: 0,
	pages: 0,
	accounts: 0
};

describe('createStore', () => {
	it('makes the store, its settings, one branch and the starting categories', async () => {
		const store = newStore({ slug: `akes-${randomUUID().slice(0, 8)}` });
		expect(await createStoreMaker(withPlatform)(admin, store)).toEqual({ status: 'created' });
		expect(await rowsOf(store)).toEqual({
			...nothing,
			tenants: 1,
			settings: 1,
			branches: 1,
			categories: 8
		});
		const { rows } = await platform.query(
			`select t.status, s.default_locale, s.order_prefix, b.is_default, b.delivery_fee_ore,
				b.free_delivery_from_ore
			from tenants t join tenant_settings s on s.tenant_id = t.id
			join branches b on b.tenant_id = t.id where t.id = $1`,
			[store.id]
		);
		expect(rows).toEqual([
			{
				status: 'active',
				default_locale: 'sv',
				order_prefix:
					'AKES' +
					store.slug
						.replace(/[^a-z]/g, '')
						.slice(4, 5)
						.toUpperCase(),
				is_default: true,
				delivery_fee_ore: 4900,
				free_delivery_from_ore: null
			}
		]);
	});

	it('names the categories in the store’s language', async () => {
		for (const [locale, name, slug] of [
			['sv', 'Frukt & grönt', 'frukt-gront'],
			['en', 'Fruit & vegetables', 'fruit-vegetables']
		] as const) {
			const store = newStore({ locale });
			await createStoreMaker(withPlatform)(admin, store);
			const { rows } = await platform.query(
				'select name, slug, image_key from categories where tenant_id = $1 order by sort_order limit 1',
				[store.id]
			);
			expect(rows).toEqual([{ name, slug, image_key: null }]);
		}
	});

	it('leaves nothing when a part fails', async () => {
		const store = newStore();
		const create = createStoreMaker(withPlatform, () =>
			Promise.resolve({
				createStoreRows,
				forgetMissingStores,
				addStartingCategories: async (...args: Parameters<typeof addStartingCategories>) => {
					await addStartingCategories(...args);
					throw new Error('Stopped here');
				}
			})
		);
		await expect(create(admin, store)).rejects.toThrow('Stopped here');
		expect(await rowsOf(store)).toEqual(nothing);
	});

	it('gives a slug to one of two sent at the same moment', async () => {
		const create = createStoreMaker(withPlatform);
		const first = newStore();
		const second = newStore({ slug: first.slug });
		const results = await Promise.all([create(admin, first), create(admin, second)]);
		expect(results.map((result) => result.status).sort()).toEqual(['created', 'slug-taken']);
		const lost = results[0].status === 'slug-taken' ? first : second;
		expect(await rowsOf(lost)).toEqual(nothing);
	});

	it('makes one store for a form that is sent twice', async () => {
		const create = createStoreMaker(withPlatform);
		const store = newStore();
		const results = await Promise.all([create(admin, store), create(admin, store)]);
		expect(results.map((result) => result.status).sort()).toEqual(['already', 'created']);
		expect((await rowsOf(store)).categories).toBe(8);
	});

	it('refuses without an admin, in each module', async () => {
		const store = newStore();
		const nobody = undefined as unknown as typeof admin;
		await expect(createStoreMaker(withPlatform)(nobody, store)).rejects.toThrow('platform admin');
		await expect(withPlatform((tx) => createStoreRows(tx, nobody, store))).rejects.toThrow(
			'platform admin'
		);
		await expect(
			withPlatform((tx) => addStartingCategories(tx, nobody, store.id, 'sv'))
		).rejects.toThrow('platform admin');
		expect(await rowsOf(store)).toEqual(nothing);
	});
});
