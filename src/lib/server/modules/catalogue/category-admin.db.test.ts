// Categories as fm_app (ADM-4): order, the fixed address, deleting and each store its own.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { addProduct } from '../../../../../tests/db/catalogue-data.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import {
	adminCategories,
	adminCategory,
	deleteCategory,
	listCategories,
	moveCategory,
	saveCategory,
	usedPictureKeys
} from './index.ts';

const owner = { role: 'owner' } as const;
let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let a: TestStore;
let b: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool(5);
	withTenant = createWithTenant(app);
	[a, b] = [await addStore(platform, 'a'), await addStore(platform, 'b')];
});
afterAll(async () => {
	await app.end();
	await platform.end();
});

const save = (
	id: string,
	version: number | null,
	name: string,
	more: { slug?: string; intro?: string } = {},
	store = a
) =>
	withTenant(store.tenantId, (tx) =>
		saveCategory(tx, owner, { id, version, values: { name, slug: '', intro: '', ...more } })
	);
const names = () =>
	withTenant(a.tenantId, async (tx) => (await listCategories(tx)).map((row) => row.name));
const remove = (id: string, store = a) =>
	withTenant(store.tenantId, (tx) => deleteCategory(tx, owner, id));

async function added(name: string) {
	const id = randomUUID();
	expect(await save(id, null, name)).toEqual({ status: 'done', id });
	return id;
}

describe('categories', () => {
	it('are added last, keep their address and move one step', async () => {
		const bread = await added('Bröd');
		await added('Cheese');
		expect((await names()).slice(-2)).toEqual(['Bröd', 'Cheese']);
		await save(bread, 1, 'Bakery', { slug: 'other' });
		const found = await withTenant(a.tenantId, (tx) => adminCategory(tx, bread));
		expect(found?.values).toEqual({ name: 'Bakery', slug: 'brod', intro: '' });

		const at = (await names()).indexOf('Bakery');
		// Pressed twice: the second finds it moved and leaves it.
		for (let press = 0; press < 2; press++)
			await withTenant(a.tenantId, (tx) => moveCategory(tx, owner, bread, at, 1));
		expect((await names()).indexOf('Bakery')).toBe(at + 1);
	});

	it('refuses the collections’ addresses and one that is taken', async () => {
		await added('Fish');
		for (const [slug, problem] of [
			['organic', 'slug-reserved'],
			['deals', 'slug-reserved'],
			['fish', 'slug-taken']
		])
			expect(await save(randomUUID(), null, 'X', { slug })).toMatchObject({
				problems: { slug: problem }
			});
	});

	it('saves once when sent twice, and overwrites nothing', async () => {
		const id = randomUUID();
		const outcomes = await Promise.all([save(id, null, 'Tea'), save(id, null, 'Tea')]);
		expect(outcomes.map((outcome) => outcome.status)).toEqual(['done', 'done']);
		await save(id, 1, 'Green tea');
		expect(await save(id, 1, 'Black tea')).toEqual({ status: 'changed' });
	});

	it('are not deleted with products of any status', async () => {
		const id = await added('Juice');
		await addProduct(platform, a, { slug: 'apple-juice', categoryId: id, status: 'archived' });
		expect(await remove(id)).toEqual({ status: 'has-products', products: 1 });
		const counts = await withTenant(a.tenantId, adminCategories);
		expect(counts.find((row) => row.id === id)?.products).toBe(1);
		const empty = await added('Empty');
		expect(await remove(empty)).toEqual({ status: 'done' });
	});

	it('are not deleted while a product is being added', async () => {
		const id = await added('Nuts');
		const adding = await platform.connect();
		await adding.query('begin');
		await adding.query(
			`insert into products (tenant_id, slug, category_id, name, vat_class)
			values ($1, 'walnuts', $2, 'Walnuts', 'food')`,
			[a.tenantId, id]
		);
		const deleted = remove(id);
		await new Promise((resolve) => setTimeout(resolve, 200));
		await adding.query('commit');
		adding.release();
		expect(await deleted).toEqual({ status: 'has-products', products: 1 });
	});

	it('keep their pictures from the nightly job', async () => {
		const key = `${a.tenantId}/${'2'.repeat(32)}`;
		const id = randomUUID();
		await withTenant(a.tenantId, (tx) =>
			saveCategory(tx, owner, {
				id,
				version: null,
				values: { name: 'Seen', slug: '', intro: '' },
				picture: { key }
			})
		);
		expect(await withTenant(a.tenantId, usedPictureKeys)).toContain(key);
	});

	it('of one store are not read or changed by another', async () => {
		const id = await added('Spices');
		expect(await withTenant(b.tenantId, (tx) => adminCategory(tx, id))).toBeNull();
		expect(await save(id, 1, 'Theirs', {}, b)).toEqual({ status: 'not-found' });
		await withTenant(b.tenantId, (tx) => moveCategory(tx, owner, id, 0, 1));
		await remove(id, b);
		expect(await names()).toContain('Spices');
	});
});

describe('who may', () => {
	it('lets only an owner change anything', async () => {
		const id = randomUUID();
		const values = { name: 'N', slug: 'n', intro: '' };
		for (const role of ['staff', 'customer'] as const) {
			const actor = { role };
			const changes: ((tx: TenantTx) => Promise<unknown>)[] = [
				(tx: TenantTx) => saveCategory(tx, actor, { id, version: null, values }),
				(tx: TenantTx) => moveCategory(tx, actor, id, 0, 1),
				(tx: TenantTx) => deleteCategory(tx, actor, id)
			];
			for (const change of changes)
				await expect(withTenant(a.tenantId, change)).rejects.toThrow('Only an owner');
		}
	});
});
