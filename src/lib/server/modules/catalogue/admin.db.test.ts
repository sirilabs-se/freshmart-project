// Saving products as fm_app: the price history, two people at once, publishing and each store its
// own (ADM-4, CAT-5, CAT-6).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import type { ProductValues } from '#lib/domain/product-form.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { addCategory } from '../../../../../tests/db/catalogue-data.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addOrder } from '../../../../../tests/db/order-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import {
	adminProduct,
	adminProducts,
	emptyValues,
	productBySlug,
	previewPrice,
	saveProduct,
	setInStock,
	type Intent
} from './index.ts';

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let a: TestStore;
let b: TestStore;
let category: string;
const picture = `${randomUUID()}/${'0'.repeat(32)}`;

beforeAll(async () => {
	platform = platformPool();
	app = appPool(5);
	withTenant = createWithTenant(app);
	[a, b] = [await addStore(platform, 'a'), await addStore(platform, 'b')];
	category = await addCategory(platform, a, { slug: 'pantry', name: 'Pantry' });
});
afterAll(async () => {
	await app.end();
	await platform.end();
});

/** A moment in the shop, such as `2026-05-01 12:00`. */
const at = (moment: string) => () =>
	new Date(
		Temporal.PlainDateTime.from(moment.replace(' ', 'T'))
			.toZonedDateTime('Europe/Stockholm')
			.toInstant().epochMilliseconds
	);
const instant = (moment: string) => at(moment)().toISOString();

const values = (more: Partial<ProductValues> = {}): ProductValues => ({
	...emptyValues,
	name: 'Oats',
	slug: `oats-${randomUUID().slice(0, 8)}`,
	categoryId: category,
	netQuantity: '500',
	netUnit: 'g',
	noAllergens: true,
	isSingleIngredient: true,
	price: '20',
	...more
});
const offer = (price: string, offerFrom: string, offerTo: string) => ({
	offerPrice: price,
	offerFrom,
	offerTo
});

const owner = { role: 'owner' } as const;

const save = (
	id: string,
	version: number | null,
	typed: ProductValues,
	moment: string,
	intent: Intent = 'save',
	store = a
) =>
	withTenant(store.tenantId, (tx) =>
		saveProduct(tx, owner, {
			id,
			version,
			values: typed,
			intent,
			// Publishing needs a picture: a product without one gets this.
			picture: intent === 'publish' && typed.netQuantity ? { key: picture } : undefined,
			branchId: store.branchId,
			clock: at(moment)
		})
	);

/** A new published product. */
async function published(moment: string, more: Partial<ProductValues> = {}) {
	const id = randomUUID();
	const typed = values(more);
	expect(await save(id, null, typed, moment, 'publish')).toEqual({ status: 'done', id });
	return { id, typed };
}

async function history(id: string) {
	const { rows } = await platform.query<{ price: number; from: Date; to: Date | null }>(
		`select h.price_ore as price, h.valid_from as "from", h.valid_to as "to"
		from price_history h join branch_products b on b.id = h.branch_product_id
		where b.product_id = $1 order by h.valid_from`,
		[id]
	);
	return rows.map((row) => [row.price, row.from.toISOString(), row.to?.toISOString() ?? null]);
}

const row = (price: number, from: string, to: string | null) => [
	price,
	instant(from),
	to && instant(to)
];

const shop = (slug: string, moment: string) =>
	withTenant(a.tenantId, (tx) =>
		productBySlug(tx, slug, {
			branchId: a.branchId,
			now: Temporal.Instant.fromEpochMilliseconds(at(moment)().getTime())
		})
	);

describe('price history', () => {
	it('follows a new price, twice on one day', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		await save(id, 1, { ...typed, price: '22' }, '2026-05-02 10:00');
		await save(id, 2, { ...typed, price: '23' }, '2026-05-02 11:00');
		// The same price again adds nothing.
		await save(id, 3, { ...typed, price: '23', name: 'Rolled oats' }, '2026-05-03 10:00');
		expect(await history(id)).toEqual([
			row(2000, '2026-05-01 10:00', '2026-05-02 10:00'),
			row(2200, '2026-05-02 10:00', '2026-05-02 11:00'),
			row(2300, '2026-05-02 11:00', null)
		]);
	});

	it('writes a planned offer, edits it and drops it before it starts', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		const planned = { ...typed, ...offer('15', '2026-05-10', '2026-05-16') };
		await save(id, 1, planned, '2026-05-02 10:00');
		expect(await history(id)).toEqual([
			row(2000, '2026-05-01 10:00', '2026-05-10 00:00'),
			row(1500, '2026-05-10 00:00', '2026-05-17 00:00'),
			row(2000, '2026-05-17 00:00', null)
		]);
		await save(
			id,
			2,
			{ ...planned, ...offer('14', '2026-05-12', '2026-05-13') },
			'2026-05-03 10:00'
		);
		expect(await history(id)).toEqual([
			row(2000, '2026-05-01 10:00', '2026-05-12 00:00'),
			row(1400, '2026-05-12 00:00', '2026-05-14 00:00'),
			row(2000, '2026-05-14 00:00', null)
		]);
		await save(id, 3, typed, '2026-05-04 10:00');
		expect(await history(id)).toEqual([row(2000, '2026-05-01 10:00', null)]);
	});

	it('keeps the first day of an edited offer, and ends a removed one at once', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		const running = { ...typed, ...offer('15', '2026-05-10', '2026-05-16') };
		await save(id, 1, running, '2026-05-10 09:00');
		await save(id, 2, { ...running, offerPrice: '14' }, '2026-05-11 09:00');
		expect((await shop(typed.slug, '2026-05-11 10:00'))?.offer).toEqual({ beforeOre: 2000 });
		await save(id, 3, typed, '2026-05-12 09:00');
		expect(await history(id)).toEqual([
			row(2000, '2026-05-01 10:00', '2026-05-10 09:00'),
			row(1500, '2026-05-10 09:00', '2026-05-11 09:00'),
			row(1400, '2026-05-11 09:00', '2026-05-12 09:00'),
			row(2000, '2026-05-12 09:00', null)
		]);
		expect(await shop(typed.slug, '2026-05-12 10:00')).toMatchObject({
			priceOre: 2000,
			offer: null
		});
	});

	it('uses the shop day on both sides of the change to summer time', async () => {
		const { id, typed } = await published('2026-03-01 10:00');
		await save(id, 1, { ...typed, ...offer('15', '2026-03-29', '2026-03-29') }, '2026-03-20 10:00');
		expect((await history(id))[1]).toEqual([
			1500,
			'2026-03-28T23:00:00.000Z',
			'2026-03-29T22:00:00.000Z'
		]);
	});

	it('never counts a draft’s price, also after archiving and publishing again', async () => {
		const id = randomUUID();
		const typed = values({ price: '90' });
		await save(id, null, typed, '2026-05-01 10:00');
		expect(await history(id)).toEqual([]);
		const offered = { ...typed, price: '20', ...offer('15', '2026-05-02', '2026-05-30') };
		await save(id, 1, offered, '2026-05-02 10:00', 'publish');
		expect(await shop(typed.slug, '2026-05-02 11:00')).toMatchObject({
			priceOre: 1500,
			offer: null
		});

		await save(id, 2, offered, '2026-05-03 10:00', 'archive');
		expect(await history(id)).toEqual([row(1500, '2026-05-02 10:00', '2026-05-03 10:00')]);
		expect(await shop(typed.slug, '2026-05-03 11:00')).toBeNull();

		// Restored, it is a draft: a high price now counts for nothing.
		await save(id, 3, { ...typed, price: '90' }, '2026-05-04 10:00', 'restore');
		await save(id, 4, { ...typed, price: '90' }, '2026-05-05 10:00');
		await save(id, 5, { ...typed, price: '20' }, '2026-05-06 10:00', 'publish');
		expect((await history(id)).map(([price]) => price)).toEqual([1500, 2000]);
	});
});

describe('two people at once', () => {
	it('saves one and tells the other, with no overlap or gap', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		const outcomes = await Promise.all([
			save(id, 1, { ...typed, price: '21' }, '2026-05-02 10:00'),
			save(id, 1, { ...typed, price: '22' }, '2026-05-02 10:00')
		]);
		expect(outcomes.map((outcome) => outcome.status).sort()).toEqual(['changed', 'done']);
		const rows = await history(id);
		expect(rows).toHaveLength(2);
		expect(rows[0][2]).toBe(rows[1][1]);
		expect(rows[1][2]).toBeNull();
	});

	it('makes one product of a new form sent twice', async () => {
		const id = randomUUID();
		const typed = values();
		const outcomes = await Promise.all([
			save(id, null, typed, '2026-05-01 10:00'),
			save(id, null, typed, '2026-05-01 10:00')
		]);
		expect(outcomes).toEqual([
			{ status: 'done', id },
			{ status: 'done', id }
		]);
		// Sent again with other text, after going back: nothing is overwritten.
		expect(await save(id, null, { ...typed, name: 'Other' }, '2026-05-01 10:01')).toEqual({
			status: 'changed'
		});
	});

	it('refuses an address that another product has', async () => {
		const { typed } = await published('2026-05-01 10:00');
		expect(
			await save(randomUUID(), null, values({ slug: typed.slug }), '2026-05-01 11:00')
		).toMatchObject({ problems: { slug: 'slug-taken' } });
	});
});

describe('publishing', () => {
	it('lists what is missing and saves nothing', async () => {
		const id = randomUUID();
		const typed = values({
			price: '',
			netQuantity: '',
			netUnit: '',
			noAllergens: false,
			isSingleIngredient: false
		});
		expect(await save(id, null, typed, '2026-05-01 10:00', 'publish')).toEqual({
			status: 'invalid',
			problems: {},
			missing: ['price', 'quantity', 'allergens', 'ingredients', 'picture']
		});
		expect(
			await withTenant(a.tenantId, (tx) => adminProduct(tx, a.branchId, id, at('2026-05-01 10:00')))
		).toBeNull();
	});

	it('does not let a published food product lose its allergen choice or address', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		expect(await save(id, 1, { ...typed, noAllergens: false }, '2026-05-02 10:00')).toMatchObject({
			missing: ['allergens']
		});
		expect(await save(id, 1, { ...typed, slug: 'new-address' }, '2026-05-02 10:00')).toMatchObject({
			problems: { slug: 'slug-fixed' }
		});
	});

	it('leaves the version alone when the switch is used', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		expect(await withTenant(a.tenantId, (tx) => setInStock(tx, owner, a.branchId, id, false))).toBe(
			true
		);
		expect((await shop(typed.slug, '2026-05-01 11:00'))?.isAvailable).toBe(false);
		expect((await save(id, 1, typed, '2026-05-02 10:00')).status).toBe('done');
		expect((await shop(typed.slug, '2026-05-02 11:00'))?.isAvailable).toBe(false);
		expect(await history(id)).toHaveLength(1);
	});
});

describe('who may', () => {
	it('lets only an owner save or ask about a price, and staff use the switch too', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		const staff = { role: 'staff' } as const;
		const customer = { role: 'customer' } as const;
		const clock = at('2026-05-02 10:00');
		const change = { id, version: 1, values: typed, intent: 'archive' as const, clock };
		for (const actor of [staff, customer]) {
			await expect(
				withTenant(a.tenantId, (tx) => saveProduct(tx, actor, { ...change, branchId: a.branchId }))
			).rejects.toThrow('Only an owner');
			await expect(
				withTenant(a.tenantId, (tx) => previewPrice(tx, actor, a.branchId, id, typed, clock))
			).rejects.toThrow('Only an owner');
		}
		await expect(
			withTenant(a.tenantId, (tx) => setInStock(tx, customer, a.branchId, id, false))
		).rejects.toThrow('Only staff');
		expect(await withTenant(a.tenantId, (tx) => setInStock(tx, staff, a.branchId, id, false))).toBe(
			true
		);
	});
});

describe('placed orders', () => {
	it('keep what they had when the product changes', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		const order = await addOrder(platform, a, {
			items: [{ productId: id, name: 'Oats', quantity: 2 }]
		});
		const lines = async () =>
			(
				await platform.query<Record<string, unknown>>(
					'select * from order_items where order_id = $1',
					[order.id]
				)
			).rows;
		const before = await lines();
		await save(id, 1, { ...typed, name: 'Other', price: '99' }, '2026-05-02 10:00', 'archive');
		expect(await lines()).toEqual(before);
	});
});

describe('pictures', () => {
	const other = `${randomUUID()}/${'1'.repeat(32)}`;
	const withPicture = (
		id: string,
		version: number,
		typed: ProductValues,
		change: { key: string } | 'remove' | undefined,
		intent: Intent = 'save'
	) =>
		withTenant(a.tenantId, (tx) =>
			saveProduct(tx, owner, {
				id,
				version,
				values: typed,
				intent,
				picture: change,
				branchId: a.branchId,
				clock: at('2026-05-02 10:00')
			})
		);
	const stored = async (id: string) =>
		(
			await platform.query<{ image_key: string | null }>(
				'select image_key from products where id = $1',
				[id]
			)
		).rows[0].image_key;

	it('are needed to publish', async () => {
		const id = randomUUID();
		const typed = values();
		await save(id, null, typed, '2026-05-01 10:00');
		expect(await withPicture(id, 1, typed, undefined, 'publish')).toMatchObject({
			missing: ['picture']
		});
		expect((await withPicture(id, 1, typed, { key: other }, 'publish')).status).toBe('done');
		expect(await stored(id)).toBe(other);
	});

	it('are replaced on a published product, and removed only from another', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		expect(await withPicture(id, 1, typed, 'remove')).toMatchObject({
			problems: { picture: 'picture-published' }
		});
		expect((await withPicture(id, 1, typed, { key: other })).status).toBe('done');
		expect(await stored(id)).toBe(other);
		expect((await withPicture(id, 2, typed, 'remove', 'archive')).status).toBe('done');
		expect(await stored(id)).toBeNull();
	});

	it('are not asked of a product published before', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		await platform.query('update products set image_key = null where id = $1', [id]);
		expect((await withPicture(id, 1, typed, undefined)).status).toBe('done');
	});
});

describe('each store its own', () => {
	it('cannot read or change another’s products, or use its categories', async () => {
		const { id, typed } = await published('2026-05-01 10:00');
		const now = at('2026-05-01 11:00');
		await withTenant(b.tenantId, async (tx) => {
			expect(await adminProduct(tx, b.branchId, id, now)).toBeNull();
			const filter = { search: typed.slug, categoryId: category, status: null, page: 1 };
			expect((await adminProducts(tx, b.branchId, filter, now)).products).toEqual([]);
			expect(await setInStock(tx, owner, a.branchId, id, false)).toBe(false);
		});
		expect(await save(id, 1, typed, '2026-05-01 11:00', 'archive', b)).toEqual({
			status: 'not-found'
		});
		expect(
			await save(randomUUID(), null, values({ categoryId: 'abc' }), '2026-05-01 11:00')
		).toMatchObject({ problems: { categoryId: 'required' } });
		expect(await save(randomUUID(), null, values(), '2026-05-01 11:00', 'save', b)).toMatchObject({
			problems: { categoryId: 'required' }
		});
		expect((await shop(typed.slug, '2026-05-01 12:00'))?.priceOre).toBe(2000);
	});
});
