// Carts, with a set clock, as fm_app (CRT-1, CRT-2, CAT-6).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { appPool, failure, platformPool } from '../../../../../tests/db/connections.ts';
import { addCategory, addProduct } from '../../../../../tests/db/catalogue-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { lockAccount } from '#lib/server/modules/accounts/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import { hashToken, newToken } from '#lib/server/tokens.ts';
import { cleanUp } from './clean-up.ts';
import { createCartFlows, type Cart, type Shopper } from './flows.ts';

// The other modules' index reads this setting of the app. Their pool is never used here: each
// function is given the test's own transaction.
vi.mock('$app/env/private', () => ({ DATABASE_APP_URL: '' }));

const day = 24 * 60 * 60_000;
const start = new Date('2026-03-01T12:00:00Z');
const later = (ms: number) => new Date(start.getTime() + ms);

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let flows: ReturnType<typeof createCartFlows>;
let a: TestStore;
let b: TestStore;
let category: string;
let apples: string;
let pears: string;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	// Promo codes have tests of their own.
	flows = createCartFlows({
		withTenant,
		defaultBranch,
		lockAccount,
		accountEmail: () => Promise.resolve(null),
		hasEarlierOrder: () => Promise.resolve(false)
	});
	a = await addStore(platform, 'a');
	b = await addStore(platform, 'b');
	await platform.query(
		'update branches set delivery_fee_ore = 4900, free_delivery_from_ore = 50000 where id = $1',
		[a.branchId]
	);
	category = await addCategory(platform, a, { slug: 'fruit', name: 'Fruit' });
	apples = await product('apples');
	pears = await product('pears');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const product = (slug: string, priceOre = 2000, options = {}): Promise<string> =>
	addProduct(platform, a, { slug, categoryId: category }, { priceOre, offer: null }, options).then(
		(added) => added.productId
	);

async function account() {
	const { rows } = await platform.query<{ id: string }>(
		'insert into accounts (tenant_id, email) values ($1, $2) returning id',
		[a.tenantId, `${randomUUID()}@example.com`]
	);
	return rows[0].id;
}

/** A browser with an IP of its own, so that no test uses up another's limits. */
const guest = (over: Partial<Shopper> = {}): Shopper => ({
	storeId: a.tenantId,
	ip: randomUUID(),
	now: start,
	accountId: null,
	token: null,
	...over
});

/** A guest with these in the cart. */
async function filled(...products: string[]) {
	const shopper = guest();
	for (const productId of products) {
		const { keepToken } = await flows.change(shopper, { kind: 'add', productId });
		shopper.token = keepToken;
	}
	return shopper;
}

const show = (shopper: Shopper, now = shopper.now) => flows.view(shopper.storeId, shopper, now);
const quantities = (cart: Cart) =>
	Object.fromEntries(cart.lines.map((line) => [line.name, line.quantity]));
const setAll = (shopper: Shopper, quantity: number) =>
	platform.query(
		`update cart_items set quantity = $1 where cart_id in
		(select id from carts where token_hash = $2 or account_id = $3)`,
		[quantity, shopper.token && hashToken(shopper.token), shopper.accountId]
	);
async function count(table: string, where: string, value: string) {
	const { rows } = await platform.query<{ count: string }>(
		`select count(*) from ${table} where ${where} = $1`,
		[value]
	);
	return Number(rows[0].count);
}

describe('a guest cart', () => {
	it('is made by the first product, and only the hash of its token is stored', async () => {
		const shopper = guest();
		expect((await show(shopper)).lines).toEqual([]);
		for (const kind of ['less', 'remove'] as const) {
			const done = await flows.change(shopper, { kind, productId: apples });
			expect([done.outcome, done.keepToken]).toEqual(['gone', null]);
		}

		const done = await flows.change(shopper, { kind: 'add', productId: apples });
		expect(done).toMatchObject({ outcome: 'added', name: 'apples', quantity: 1 });
		const token = done.keepToken!;
		expect(Buffer.from(token, 'base64url')).toHaveLength(32);
		const { rows } = await platform.query<Record<string, unknown>>(
			'select * from carts where token_hash = $1',
			[hashToken(token)]
		);
		expect(rows).toHaveLength(1);
		expect(JSON.stringify(rows)).not.toContain(token);
	});

	it('takes one more, one less, a removal and clearing', async () => {
		const shopper = await filled(apples, apples, pears);
		expect(quantities(await show(shopper))).toEqual({ apples: 2, pears: 1 });
		const less = await flows.change(shopper, { kind: 'less', productId: apples });
		expect([less.outcome, less.quantity]).toEqual(['changed', 1]);
		const last = await flows.change(shopper, { kind: 'less', productId: apples });
		expect([last.outcome, quantities(last.cart)]).toEqual(['removed', { pears: 1 }]);
		await flows.change(shopper, { kind: 'add', productId: apples });
		const removed = await flows.change(shopper, { kind: 'remove', productId: pears });
		expect(quantities(removed.cart)).toEqual({ apples: 1 });
		const cleared = await flows.change(shopper, { kind: 'clear' });
		expect([cleared.outcome, cleared.cart.lines, cleared.cart.totalOre]).toEqual([
			'cleared',
			[],
			0
		]);
	});

	it('stops at 99 of a product and at 100 products', async () => {
		const shopper = await filled(apples);
		await setAll(shopper, 99);
		const more = await flows.change(shopper, { kind: 'add', productId: apples });
		expect([more.outcome, more.quantity]).toEqual(['at-max', 99]);

		const { rows } = await platform.query<{ id: string }>(
			'select id from carts where token_hash = $1',
			[hashToken(shopper.token!)]
		);
		for (let i = 0; i < 99; i++) {
			const id = await product(`many-${i}`);
			await platform.query(
				'insert into cart_items (tenant_id, cart_id, product_id, quantity) values ($1, $2, $3, 1)',
				[a.tenantId, rows[0].id, id]
			);
		}
		const full = await flows.change(shopper, { kind: 'add', productId: pears });
		expect([full.outcome, full.cart.lines.length]).toEqual(['full', 100]);
		expect(
			await failure(platform.query('update cart_items set quantity = 100 where quantity = 99'))
		).toMatch(/cart_items_quantity_check/);
	});

	it('loses nothing when changes are made at the same moment, and never passes 99', async () => {
		const shopper = await filled(apples);
		const add = (productId: string) => flows.change(shopper, { kind: 'add', productId });
		await Promise.all(Array.from({ length: 10 }, () => [add(apples), add(pears)]).flat());
		expect(quantities(await show(shopper))).toEqual({ apples: 11, pears: 10 });

		await setAll(shopper, 95);
		const outcomes = await Promise.all(Array.from({ length: 10 }, () => add(apples)));
		expect(outcomes.filter((done) => done.outcome === 'at-max')).toHaveLength(6);
		expect(quantities(await show(shopper))).toMatchObject({ apples: 99 });
	});

	it('is limited to 100 new ones per IP in an hour', async () => {
		const ip = randomUUID();
		for (let i = 0; i < 100; i++) {
			await flows.change(guest({ ip }), { kind: 'add', productId: apples });
		}
		const over = await flows.change(guest({ ip }), { kind: 'add', productId: apples });
		expect([over.outcome, over.keepToken]).toEqual(['too-many', null]);
		const after = guest({ ip, now: later(60 * 60_000) });
		expect((await flows.change(after, { kind: 'add', productId: apples })).outcome).toBe('added');
	});

	it('lasts 30 days from the last change, and is then deleted', async () => {
		const shopper = await filled(apples);
		const hash = hashToken(shopper.token!);
		await flows.change({ ...shopper, now: later(10 * day) }, { kind: 'add', productId: apples });
		expect((await show(shopper, later(40 * day - 1))).lines).toHaveLength(1);
		expect((await show(shopper, later(40 * day))).lines).toEqual([]);

		await withTenant(a.tenantId, (tx) => cleanUp(tx, later(40 * day)));
		expect(await count('carts', 'token_hash', hash)).toBe(1);
		await withTenant(a.tenantId, (tx) => cleanUp(tx, later(40 * day + 1)));
		expect(await count('carts', 'token_hash', hash)).toBe(0);
	});

	it('of one store is nothing in another, and no other guest sees it', async () => {
		const shopper = await filled(apples);
		const elsewhere = { ...shopper, storeId: b.tenantId };
		expect((await show(elsewhere)).lines).toEqual([]);
		const removed = await flows.change(elsewhere, { kind: 'remove', productId: apples });
		expect(removed.outcome).toBe('gone');
		await flows.change(elsewhere, { kind: 'clear' });
		const other = guest({ token: newToken() });
		expect((await show(other)).lines).toEqual([]);
		await flows.change(other, { kind: 'clear' });
		expect(quantities(await show(shopper))).toEqual({ apples: 1 });
		// Another store's product cannot be added.
		const own = await flows.change(guest(), { kind: 'add', productId: b.productId });
		expect([own.outcome, own.keepToken]).toEqual(['unavailable', null]);
	});
});

describe('products that cannot be bought', () => {
	it('cannot be added, and a refused addition makes no cart', async () => {
		const soldOut = await product('sold-out', 2000, { isAvailable: false });
		const old = await product('old');
		const gone = [soldOut, old];
		await platform.query("update products set status = 'archived' where id = $1", [old]);
		for (const productId of [...gone, a.productId, randomUUID()]) {
			const done = await flows.change(guest(), { kind: 'add', productId });
			expect([done.outcome, done.keepToken, done.cart.lines]).toEqual(['unavailable', null, []]);
		}
	});

	it('stay as marked lines that are not counted, block the checkout and can be removed', async () => {
		const soldOut = await product('later-sold-out');
		const archived = await product('later-archived');
		const shopper = await filled(apples, soldOut, archived);
		await platform.query('update branch_products set is_available = false where product_id = $1', [
			soldOut
		]);
		await platform.query("update products set status = 'archived' where id = $1", [archived]);

		const cart = await show(shopper);
		expect(cart.lines.map((l) => [l.name, l.unitPriceOre, l.lineTotalOre, l.slug])).toEqual([
			['apples', 2000, 2000, 'apples'],
			['later-sold-out', null, null, 'later-sold-out'],
			['later-archived', null, null, null]
		]);
		expect(cart).toMatchObject({ count: 1, subtotalOre: 2000, totalOre: 6900, blocked: true });
		for (const kind of ['add', 'less'] as const) {
			const done = await flows.change(shopper, { kind, productId: soldOut });
			expect([done.outcome, done.quantity]).toEqual(['unavailable', 1]);
		}
		await flows.change(shopper, { kind: 'remove', productId: soldOut });
		const done = await flows.change(shopper, { kind: 'remove', productId: archived });
		expect(done.cart).toMatchObject({ count: 1, blocked: false });
	});
});

describe('prices', () => {
	it('come from the catalogue each time, with free delivery at the limit', async () => {
		const cheese = await product('cheese', 49999);
		const shopper = await filled(cheese);
		expect(await show(shopper)).toMatchObject({
			subtotalOre: 49999,
			deliveryOre: 4900,
			totalOre: 54899,
			untilFreeDeliveryOre: 1,
			freeDeliveryFromOre: 50000
		});
		await platform.query('update branch_products set price_ore = 50000 where product_id = $1', [
			cheese
		]);
		expect(await show(shopper)).toMatchObject({
			subtotalOre: 50000,
			deliveryOre: 0,
			totalOre: 50000,
			untilFreeDeliveryOre: 0
		});
	});
});

describe('signing in', () => {
	it("adds the guest cart to the account's cart, up to 99, and deletes it", async () => {
		const accountId = await account();
		const signedIn = guest({ accountId });
		await flows.change(signedIn, { kind: 'add', productId: apples });
		await setAll(signedIn, 98);
		const shopper = await filled(apples, apples, pears);

		await flows.merge(a.tenantId, accountId, shopper.token!, start);
		expect(quantities(await show(signedIn))).toEqual({ apples: 99, pears: 1 });
		expect(await count('carts', 'token_hash', hashToken(shopper.token!))).toBe(0);
		expect((await show(shopper)).lines).toEqual([]);
	});

	it('adds it once for two requests at the same moment', async () => {
		for (let i = 0; i < 5; i++) {
			const accountId = await account();
			const shopper = await filled(apples, apples);
			const merge = () => flows.merge(a.tenantId, accountId, shopper.token!, start);
			await Promise.all([merge(), merge()]);
			expect(quantities(await show(guest({ accountId })))).toEqual({ apples: 2 });
		}
	});

	it('adds what was left behind at the next change', async () => {
		const accountId = await account();
		const shopper = await filled(apples);
		const done = await flows.change({ ...shopper, accountId }, { kind: 'add', productId: pears });
		expect([done.forgetToken, done.keepToken]).toEqual([true, null]);
		expect(quantities(done.cart)).toEqual({ apples: 1, pears: 1 });
	});

	it("keeps each account to its own cart, and the account's cart goes with the account", async () => {
		const owner = await account();
		const other = await account();
		await flows.change(guest({ accountId: owner }), { kind: 'add', productId: apples });
		const intruder = guest({ accountId: other });
		expect((await show(intruder)).lines).toEqual([]);
		expect((await flows.change(intruder, { kind: 'remove', productId: apples })).outcome).toBe(
			'gone'
		);
		await flows.change(intruder, { kind: 'clear' });
		expect((await show(guest({ accountId: owner }))).lines).toHaveLength(1);
		await platform.query('delete from accounts where id = $1', [owner]);
		expect(await count('carts', 'account_id', owner)).toBe(0);
	});

	it("deletes an account's cart 12 months after its last change", async () => {
		const accountId = await account();
		await flows.change(guest({ accountId }), { kind: 'add', productId: apples });
		await withTenant(a.tenantId, (tx) => cleanUp(tx, new Date('2027-03-01T12:00:00Z')));
		expect(await count('carts', 'account_id', accountId)).toBe(1);
		await withTenant(a.tenantId, (tx) => cleanUp(tx, new Date('2027-03-01T12:00:00.001Z')));
		expect(await count('carts', 'account_id', accountId)).toBe(0);
	});
});
