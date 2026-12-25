// The orders of an account: reading, cancelling and ordering again, as fm_app (ORD-7 to ORD-9).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { addCategory, addProduct } from '../../../../../tests/db/catalogue-data.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addOrder, type TestOrder } from '../../../../../tests/db/order-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { createWithTenant, type TenantTx, type WithTenant } from '#lib/server/db/tenant.ts';
import { headerAccount, lockAccount } from '#lib/server/modules/accounts/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import { addMessage } from '#lib/server/notifications/index.ts';
import { createCancel, type Cancelling } from './cancel.ts';
import { createCartFlows } from './flows.ts';
import { lastDelivered, listOrders, ownOrder } from './my-orders.ts';
import { hasEarlierOrder } from './orders.ts';

// The other modules' index reads this setting of the app. Their pool is never used here.
vi.mock('$app/env/private', () => ({ DATABASE_APP_URL: '' }));

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let a: TestStore;
let b: TestStore;
let cancelOrder: ReturnType<typeof createCancel>;
let carts: ReturnType<typeof createCartFlows>;
let category: string;
const products: Record<string, string> = {};

async function product(name: string, priceOre = 2000) {
	const added = await addProduct(
		platform,
		a,
		{ slug: name.toLowerCase().replace(/\W/g, ''), name, categoryId: category },
		{ priceOre, offer: null }
	);
	return (products[name] = added.productId);
}

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	a = await addStore(platform, 'mine-a');
	b = await addStore(platform, 'mine-b');
	category = await addCategory(platform, a, { slug: 'shelf', name: 'Shelf' });
	await product('Apples');
	await product('Soap', 3000);
	await product('Juice 100% apple');
	cancelOrder = createCancel({ withTenant, addMessage });
	carts = createCartFlows({
		withTenant,
		defaultBranch,
		lockAccount,
		accountEmail: async (tx, id) => (await headerAccount(tx, id))?.email ?? null,
		hasEarlierOrder
	});
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

async function account() {
	const email = `${randomUUID()}@example.com`;
	const { rows } = await platform.query<{ id: string }>(
		'insert into accounts (tenant_id, email) values ($1, $2) returning id',
		[a.tenantId, email]
	);
	return { id: rows[0].id, email };
}

const item = (name: string, quantity = 1) => ({ productId: products[name], name, quantity });
const order = (values: TestOrder) => addOrder(platform, a, { items: [item('Apples')], ...values });
const inA = <T>(work: (tx: TenantTx) => Promise<T>) => withTenant(a.tenantId, work);
const day = 24 * 60 * 60_000;
const cancel = (which: Cancelling, viewer: string | null = null, flows = cancelOrder) =>
	flows(a.tenantId, which, {
		viewer,
		now: new Date(),
		placedAfter: new Date(Date.now() - 90 * day)
	});

async function stateOf(orderId: string, email: string) {
	const one = async (text: string, value: string) =>
		(await platform.query<Record<string, unknown>>(text, [value])).rows;
	return {
		status: (await one('select status from orders where id = $1', orderId))[0].status,
		events: await one(
			`select actor_account_id from order_events where order_id = $1 and type = 'cancelled'`,
			orderId
		),
		mails: await one(
			`select template, locale, payload from notifications where recipient = $1`,
			email
		)
	};
}

/** The store packs an order: the step that milestone 5 will make, with the order's row locked. */
async function pack(orderId: string, client: pg.PoolClient) {
	const { rows } = await client.query<{ status: string }>(
		'select status from orders where id = $1 for update',
		[orderId]
	);
	if (rows[0].status !== 'placed') return false;
	await client.query(`update orders set status = 'packed' where id = $1`, [orderId]);
	return true;
}

describe('cancelling', () => {
	it('cancels once, with one event and one email, also twice at the same moment', async () => {
		const me = await account();
		const { id, number } = await order({ accountId: me.id, email: me.email, locale: 'sv' });
		const which = { accountId: me.id, number };
		const outcomes = await Promise.all([cancel(which, me.id), cancel(which, me.id)]);
		expect(outcomes.sort()).toEqual(['already', 'cancelled']);
		expect(await stateOf(id, me.email)).toEqual({
			status: 'cancelled',
			events: [{ actor_account_id: me.id }],
			mails: [{ template: 'order-cancelled', locale: 'sv', payload: { number, totalOre: 6900 } }]
		});
	});

	it('that packing got to first says it is too late', async () => {
		const me = await account();
		const { id, number } = await order({ accountId: me.id, email: me.email });
		const store = await platform.connect();
		try {
			await store.query('begin');
			expect(await pack(id, store)).toBe(true);
			const cancelling = cancel({ accountId: me.id, number });
			// It waits for the row.
			await new Promise((resolve) => setTimeout(resolve, 200));
			await store.query('commit');
			expect(await cancelling).toBe('too-late');
		} finally {
			store.release();
		}
		expect(await stateOf(id, me.email)).toMatchObject({ status: 'packed', events: [], mails: [] });
	});

	it('that gets to the order first stops the packing', async () => {
		const me = await account();
		const { id, number } = await order({ accountId: me.id, email: me.email });
		let packing: Promise<boolean> | undefined;
		const store = await platform.connect();
		const slow = createCancel({
			withTenant,
			// The store tries while the cancel holds the row.
			addMessage: async (tx, message) => {
				await store.query('begin');
				packing = pack(id, store);
				await new Promise((resolve) => setTimeout(resolve, 200));
				await addMessage(tx, message);
			}
		});
		try {
			expect(await cancel({ accountId: me.id, number }, me.id, slow)).toBe('cancelled');
			expect(await packing).toBe(false);
			await store.query('commit');
		} finally {
			store.release();
		}
		expect(await stateOf(id, me.email)).toMatchObject({ status: 'cancelled' });
	});

	it('is undone when the email cannot be added', async () => {
		const me = await account();
		const { id, number } = await order({ accountId: me.id, email: me.email });
		const failing = createCancel({
			withTenant,
			addMessage: (tx, message) => addMessage(tx, { ...message, locale: 'de' as 'sv' })
		});
		await expect(cancel({ accountId: me.id, number }, me.id, failing)).rejects.toThrow();
		expect(await stateOf(id, me.email)).toEqual({ status: 'placed', events: [], mails: [] });
	});

	it('by the link names the owner only when the owner is signed in', async () => {
		const [me, other] = [await account(), await account()];
		for (const [viewer, actor] of [
			[me.id, me.id],
			[other.id, null],
			[null, null]
		]) {
			const { id, token } = await order({ accountId: me.id, email: me.email });
			expect(await cancel({ linkToken: token }, viewer)).toBe('cancelled');
			expect((await stateOf(id, me.email)).events).toEqual([{ actor_account_id: actor }]);
		}
	});

	it('finds nothing by a wrong or an expired link', async () => {
		const { token } = await order({ age: 91 });
		expect(await cancel({ linkToken: token })).toBe('not-found');
		expect(await cancel({ linkToken: 'wrong' })).toBe('not-found');
	});

	it('lets a first-order code work again', async () => {
		const me = await account();
		const { number } = await order({ accountId: me.id, email: me.email });
		expect(await inA((tx) => hasEarlierOrder(tx, me.id, me.email))).toBe(true);
		await cancel({ accountId: me.id, number }, me.id);
		expect(await inA((tx) => hasEarlierOrder(tx, me.id, me.email))).toBe(false);
	});
});

describe("another customer's order, or another store's", () => {
	it('can be neither seen, cancelled nor ordered again', async () => {
		const [me, other] = [await account(), await account()];
		const { number } = await order({ accountId: me.id, status: 'placed' });
		// A guest's order with the same email is not listed either.
		await order({ email: other.email });
		const all = { search: '', filter: 'all' as const, page: 1 };
		expect(await inA((tx) => listOrders(tx, other.id, all))).toMatchObject({
			any: false,
			orders: []
		});
		expect(await inA((tx) => ownOrder(tx, other.id, number))).toBeNull();
		expect(await cancel({ accountId: other.id, number })).toBe('not-found');
		const shopper = { storeId: a.tenantId, ip: randomUUID(), now: new Date(), token: null };
		expect(await carts.again({ ...shopper, accountId: other.id }, number)).toBeNull();

		const inB = <T>(work: (tx: TenantTx) => Promise<T>) => withTenant(b.tenantId, work);
		expect(await inB((tx) => ownOrder(tx, me.id, number))).toBeNull();
		expect(await inB((tx) => listOrders(tx, me.id, all))).toMatchObject({ orders: [] });
		expect(await inB((tx) => lastDelivered(tx, me.id))).toBeNull();
		expect(await carts.again({ ...shopper, storeId: b.tenantId, accountId: me.id }, number)).toBe(
			null
		);
		expect(
			await cancelOrder(
				b.tenantId,
				{ accountId: me.id, number },
				{ viewer: me.id, now: new Date(), placedAfter: new Date(0) }
			)
		).toBe('not-found');
		expect(await inA((tx) => ownOrder(tx, me.id, number))).toMatchObject({ status: 'placed' });
	});
});

describe('the list', () => {
	it('searches, filters and pages together, with % as an ordinary character', async () => {
		const me = await account();
		for (let i = 0; i < 21; i++)
			await order({ accountId: me.id, status: 'delivered', age: 30 - i });
		const juice = await order({ accountId: me.id, items: [item('Juice 100% apple')] });
		const soap = await order({ accountId: me.id, status: 'packed', items: [item('Soap')], age: 1 });
		const list = (search: string, filter: 'all' | 'processing' | 'delivered' = 'all', page = 1) =>
			inA((tx) => listOrders(tx, me.id, { search, filter, page }));
		const numbers = async (...args: Parameters<typeof list>) =>
			(await list(...args)).orders.map((found) => found.number);

		expect(await list('')).toMatchObject({ any: true, page: 1, pages: 2 });
		expect((await numbers('')).slice(0, 2)).toEqual([juice.number, soap.number]);
		expect(await numbers('', 'all', 2)).toHaveLength(3);
		expect(await list('', 'all', 99)).toMatchObject({ page: 2 });
		expect(await numbers('', 'processing')).toEqual([juice.number, soap.number]);
		expect(await list('APPLE', 'delivered', 2)).toMatchObject({ page: 2, pages: 2 });
		expect(await numbers('%')).toEqual([juice.number]);
		expect(await numbers('_')).toEqual([]);
		expect(await numbers('\\')).toEqual([]);
		expect(await numbers(soap.number.toLowerCase())).toEqual([soap.number]);
		expect(await list('nothing')).toMatchObject({ any: true, orders: [] });
	});

	it('gives 5 pictures and counts the rest', async () => {
		const me = await account();
		const items = [];
		for (let i = 0; i < 8; i++) {
			await product(`Thing ${i}`);
			items.push(item(`Thing ${i}`));
		}
		await order({ accountId: me.id, items });
		const found = await inA((tx) => listOrders(tx, me.id, { search: '', filter: 'all', page: 1 }));
		expect(found.orders[0].products).toHaveLength(5);
		expect(found.orders[0].more).toBe(3);
	});

	it('the last delivered order is not a newer cancelled one', async () => {
		const me = await account();
		const delivered = await order({ accountId: me.id, status: 'delivered', age: 5 });
		await order({ accountId: me.id, status: 'cancelled' });
		expect(await inA((tx) => lastDelivered(tx, me.id))).toMatchObject({ number: delivered.number });
	});
});

describe('ordering again', () => {
	const shopper = (accountId: string) => ({
		storeId: a.tenantId,
		ip: randomUUID(),
		now: new Date(),
		accountId,
		token: null
	});
	const add = (accountId: string, name: string) =>
		carts.change(shopper(accountId), { kind: 'add', productId: products[name] });

	it("keeps the cart, uses today's prices and names what cannot be bought", async () => {
		const me = await account();
		await product('Pears', 2500);
		await product('Gone');
		const { number } = await order({
			accountId: me.id,
			items: [item('Pears', 3), item('Gone'), item('Soap', 2)]
		});
		await platform.query(`update products set status = 'archived' where id = $1`, [products.Gone]);
		await add(me.id, 'Apples');

		const result = (await carts.again(shopper(me.id), number))!;
		expect(result.again).toEqual({ added: 5, missing: ['Gone'], limited: false });
		expect(result.cart.lines.map((line) => [line.name, line.quantity, line.unitPriceOre])).toEqual([
			['Apples', 1, 2000],
			['Pears', 3, 2500],
			['Soap', 2, 3000]
		]);
		const only = (await carts.again(shopper(me.id), number, [products.Soap]))!;
		expect(only.again).toEqual({ added: 2, missing: [], limited: false });
	});

	it('stays within 99 of a product and says so', async () => {
		const me = await account();
		const { number } = await order({ accountId: me.id, items: [item('Apples', 60)] });
		expect((await carts.again(shopper(me.id), number))!.again.added).toBe(60);
		const second = (await carts.again(shopper(me.id), number))!;
		expect(second.again).toEqual({ added: 39, missing: [], limited: true });
		expect(second.cart.lines[0].quantity).toBe(99);
	});

	it('stays within 100 lines', async () => {
		const me = await account();
		const items = [];
		for (let i = 0; i < 101; i++) {
			await product(`Line ${i}`);
			items.push(item(`Line ${i}`));
		}
		const { number } = await order({ accountId: me.id, items });
		const result = (await carts.again(shopper(me.id), number))!;
		expect(result.again).toEqual({ added: 100, missing: [], limited: true });
		expect(result.cart.lines).toHaveLength(100);
	});
});
