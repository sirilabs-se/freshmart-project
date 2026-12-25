// What staff see of the orders and do with them, as fm_app.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { createWithTenant, type TenantTx, type WithTenant } from '#lib/server/db/tenant.ts';
import { addMessage } from '#lib/server/notifications/outbox.ts';
import { cancelReasons } from '#lib/domain/order.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addOrder } from '../../../../../tests/db/order-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { createCancel } from './cancel.ts';
import { sellerOf } from '#lib/domain/receipt.ts';
import { messageStore, storeSettings } from '#lib/server/modules/tenancy/index.ts';
import { createStaffOrders, type Actor } from './staff.ts';

// The other modules' index reads this setting of the app. Their pool is never used here.
vi.mock('$app/env/private', () => ({ DATABASE_APP_URL: '' }));

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let store: TestStore;
let other: TestStore;
let anna: Actor;
let bo: Actor;

const names = new Map<string, string>();
const staff = createStaffOrders({
	nameOf: (_tx, accountId) => Promise.resolve(names.get(accountId) ?? null),
	addMessage,
	storeSeller: async (tx) => sellerOf((await messageStore(tx)).name, await storeSettings(tx))
});

async function addStaff(name: string, role: 'staff' | 'owner' = 'staff'): Promise<Actor> {
	const { rows } = await platform.query<{ id: string }>(
		`insert into accounts (tenant_id, email, role) values ($1, $2, $3) returning id`,
		[store.tenantId, `${name.replaceAll(' ', '.').toLowerCase()}@example.com`, role]
	);
	names.set(rows[0].id, name);
	return { accountId: rows[0].id, role };
}

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	store = await addStore(platform, 'staff');
	other = await addStore(platform, 'staff-other');
	anna = await addStaff('Anna Berg');
	bo = await addStaff('Bo Ek', 'owner');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const inStore = <T>(run: (tx: TenantTx) => Promise<T>, id = store.tenantId) => withTenant(id, run);
const read = (number: string) => inStore((tx) => staff.order(tx, anna, number));
const seenOf = async (number: string) => (await read(number))!.lastEventId;

const pack = async (actor: Actor, number: string, seen: string | null) =>
	inStore((tx) => staff.move(tx, actor, { number, seen, to: 'packed', now: new Date() }));
const cancel = (actor: Actor, number: string, seen: string | null, reason = 'other' as const) =>
	inStore((tx) => staff.cancel(tx, actor, { number, seen, reason, now: new Date() }));

/** An order with the event "placed", as the checkout makes it. */
async function placed(order: Parameters<typeof addOrder>[2] = {}) {
	const added = await addOrder(platform, store, order);
	await platform.query(
		`insert into order_events (tenant_id, order_id, type, created_at) values ($1, $2, 'placed', now())`,
		[store.tenantId, added.id]
	);
	return added;
}

const eventsOf = async (orderId: string) =>
	(
		await platform.query<{ type: string; actor_name: string | null; data: object }>(
			'select type, actor_name, data from order_events where order_id = $1 order by id',
			[orderId]
		)
	).rows;
const emailsTo = async (recipient: string) =>
	(await platform.query('select 1 from notifications where recipient = $1', [recipient])).rowCount;

describe('the steps of an order', () => {
	it('goes to packed and out for delivery, says who did it, and sends nothing', async () => {
		const email = 'steps@example.com';
		const { id, number } = await placed({ email });
		expect(await pack(anna, number, await seenOf(number))).toEqual({ status: 'done' });
		const seen = await seenOf(number);
		const sent = await inStore((tx) =>
			staff.move(tx, bo, { number, seen, to: 'out_for_delivery', now: new Date() })
		);
		expect(sent).toEqual({ status: 'done' });
		expect((await read(number))!.status).toBe('out_for_delivery');
		expect(await eventsOf(id)).toMatchObject([
			{ type: 'placed', actor_name: null },
			{ type: 'packed', actor_name: 'Anna Berg' },
			{ type: 'out_for_delivery', actor_name: 'Bo Ek' }
		]);
		expect(await emailsTo(email)).toBe(0);
	});

	it('takes one step when the same form is sent twice, at once', async () => {
		const { id, number } = await placed();
		const seen = await seenOf(number);
		const outcomes = await Promise.all([pack(anna, number, seen), pack(anna, number, seen)]);
		expect(outcomes).toEqual([{ status: 'done' }, { status: 'done' }]);
		expect((await read(number))!.status).toBe('packed');
		expect(await eventsOf(id)).toHaveLength(2);
	});

	it('lets one of two staff members act at once, and tells the other who did', async () => {
		for (let round = 0; round < 5; round++) {
			const { id, number } = await placed();
			const seen = await seenOf(number);
			const [first, second] = await Promise.all([
				pack(anna, number, seen),
				cancel(bo, number, seen)
			]);
			const events = await eventsOf(id);
			expect(events).toHaveLength(2);
			if (first.status === 'done') {
				expect(second).toEqual({ status: 'changed', by: 'Anna Berg' });
				expect(events[1].type).toBe('packed');
			} else {
				expect(first).toEqual({ status: 'changed', by: 'Bo Ek' });
				expect(second).toEqual({ status: 'done' });
				expect(events[1].type).toBe('cancelled');
			}
		}
	});

	it('lets one of staff and customer act at once', async () => {
		const customerCancel = createCancel({ withTenant, addMessage });
		for (let round = 0; round < 5; round++) {
			const { id, number, token } = await placed();
			const seen = await seenOf(number);
			const [theirs, mine] = await Promise.all([
				customerCancel(
					store.tenantId,
					{ linkToken: token },
					{ viewer: null, now: new Date(), placedAfter: new Date(0) }
				),
				pack(anna, number, seen)
			]);
			expect(await eventsOf(id)).toHaveLength(2);
			if (mine.status === 'done') expect(theirs).toBe('too-late');
			else {
				expect(theirs).toBe('cancelled');
				expect(mine).toEqual({ status: 'changed', by: null });
			}
		}
	});

	it('changes nothing on a delivered or cancelled order', async () => {
		for (const status of ['delivered', 'cancelled'] as const) {
			const { id, number } = await placed({ status });
			const seen = await seenOf(number);
			expect(await pack(anna, number, seen)).toEqual({ status: 'not-allowed' });
			expect(await cancel(anna, number, seen)).toEqual({ status: 'not-allowed' });
			expect((await read(number))!.status).toBe(status);
			expect(await eventsOf(id)).toHaveLength(1);
		}
	});

	it.each(cancelReasons)('cancels with the reason %s and sends one email', async (reason) => {
		const email = `${reason}@example.com`;
		const { id, number } = await placed({ email });
		const seen = await seenOf(number);
		const twice = () =>
			inStore((tx) => staff.cancel(tx, anna, { number, seen, reason, now: new Date() }));
		expect(await twice()).toEqual({ status: 'done' });
		expect(await twice()).toEqual({ status: 'done' });
		expect(await read(number)).toMatchObject({ status: 'cancelled', cancelReason: reason });
		expect((await eventsOf(id))[1]).toMatchObject({ type: 'cancelled', data: { reason } });
		expect(await emailsTo(email)).toBe(1);
	});

	it('cancels an order whose email is emptied, without an email', async () => {
		const { id, number } = await placed();
		await platform.query('update orders set email = null, phone = null where id = $1', [id]);
		expect(await cancel(anna, number, await seenOf(number))).toEqual({ status: 'done' });
	});
});

describe('who may', () => {
	it('refuses a customer in every function', async () => {
		const { id, number } = await placed();
		const customer: Actor = { accountId: anna.accountId, role: 'customer' };
		const step = { number, seen: null, now: new Date() };
		const calls: ((tx: TenantTx) => Promise<unknown>)[] = [
			(tx) => staff.list(tx, customer, { tab: 'placed', search: '', page: 1 }),
			(tx) => staff.arrivals(tx, customer, '00000000-0000-0000-0000-000000000000'),
			(tx) => staff.order(tx, customer, number),
			(tx) => staff.move(tx, customer, { ...step, to: 'packed' }),
			(tx) => staff.cancel(tx, customer, { ...step, reason: 'other' }),
			(tx) => staff.preview(tx, customer, { ...step, quantities: [] }),
			(tx) => staff.lower(tx, customer, { ...step, quantities: [] }),
			(tx) => staff.deliveries(tx, customer),
			(tx) => staff.deliver(tx, customer, { ...step, method: 'card' }),
			(tx) => staff.correctPayment(tx, customer, { ...step, method: 'card', comment: 'x' })
		];
		expect(calls).toHaveLength(Object.keys(staff).length);
		for (const call of calls) await expect(inStore(call)).rejects.toThrow('Only staff');
		expect(await eventsOf(id)).toHaveLength(1);
	});

	it('keeps one store out of the orders of another', async () => {
		const { id, number } = await placed();
		const there = <T>(run: (tx: TenantTx) => Promise<T>) => inStore(run, other.tenantId);
		const step = { number, seen: null, now: new Date() };

		const list = await there((tx) =>
			staff.list(tx, anna, { tab: 'placed', search: number, page: 1 })
		);
		expect(list.orders).toEqual([]);
		expect(list.counts.placed).toBe(0);
		expect(
			await there((tx) => staff.arrivals(tx, anna, '00000000-0000-0000-0000-000000000000'))
		).toBe(1); // its own seed order
		expect(await there((tx) => staff.order(tx, anna, number))).toBeNull();
		expect(await there((tx) => staff.move(tx, anna, { ...step, to: 'packed' }))).toEqual({
			status: 'not-found'
		});
		expect(await there((tx) => staff.cancel(tx, anna, { ...step, reason: 'other' }))).toEqual({
			status: 'not-found'
		});
		const lowered = { ...step, quantities: [{ productId: store.productId, quantity: 0 }] };
		for (const run of [staff.preview, staff.lower])
			expect(await there((tx) => run(tx, anna, lowered))).toEqual({ status: 'not-found' });
		expect(await eventsOf(id)).toHaveLength(1);
	});
});

describe('lowering quantities', () => {
	let second: string;
	beforeAll(async () => {
		const { rows } = await platform.query<{ id: string }>(
			`insert into products (tenant_id, category_id, slug, name, vat_class)
			values ($1, $2, 'rye-bread', 'Rye bread', 'standard') returning id`,
			[store.tenantId, store.categoryId]
		);
		second = rows[0].id;
	});

	/** Three of one and one of another at 20 kronor, 10 % off, and a delivery fee. */
	async function twoLines(
		order: Parameters<typeof addOrder>[2] = {},
		{ feeOre = 4900 }: { feeOre?: number } = {}
	) {
		const added = await placed({
			...order,
			items: [
				{ productId: store.productId, name: 'Oat milk', quantity: 3 },
				{ productId: second, name: 'Rye bread', quantity: 1 }
			]
		});
		await platform.query(
			`update orders set promo_code = 'TEN', promo_percent = 10, subtotal_ore = 8000,
			discount_ore = 800, delivery_fee_ore = $2, total_ore = 7200 + $2 where id = $1`,
			[added.id, feeOre]
		);
		return added;
	}
	const want = (oat: number, rye = 1) => [
		{ productId: store.productId, quantity: oat },
		{ productId: second, quantity: rye }
	];
	const lower = (actor: Actor, number: string, seen: string | null, quantities = want(1)) =>
		inStore((tx) => staff.lower(tx, actor, { number, seen, quantities, now: new Date() }));
	const stored = async (id: string) => ({
		...(
			await platform.query<object>(
				`select status, subtotal_ore, discount_ore, delivery_fee_ore, total_ore, vat_lines
				from orders where id = $1`,
				[id]
			)
		).rows[0],
		lines: (
			await platform.query<{ quantity: number; quantity_ordered: number }>(
				'select quantity, quantity_ordered from order_items where order_id = $1 order by id',
				[id]
			)
		).rows
	});

	it('saves the new quantities, sums, VAT lines, event and one email', async () => {
		const email = 'lowered@example.com';
		const { id, number } = await twoLines({ email });
		const seen = await seenOf(number);
		expect(
			await inStore((tx) =>
				staff.preview(tx, anna, { number, seen, quantities: want(1, 0), now: new Date() })
			)
		).toEqual({
			status: 'ok',
			changes: [
				{ name: 'Oat milk', from: 3, to: 1 },
				{ name: 'Rye bread', from: 1, to: 0 }
			],
			oldTotalOre: 12_100,
			newTotalOre: 6700
		});
		expect(await lower(anna, number, seen, want(1, 0))).toEqual({ status: 'done' });
		expect(await stored(id)).toEqual({
			status: 'placed',
			subtotal_ore: 2000,
			discount_ore: 200,
			delivery_fee_ore: 4900,
			total_ore: 6700,
			vat_lines: [
				{ percent: 12, amountOre: 1800, vatOre: 193 },
				{ percent: 25, amountOre: 4900, vatOre: 980 }
			],
			lines: [
				{ quantity: 1, quantity_ordered: 3 },
				{ quantity: 0, quantity_ordered: 1 }
			]
		});
		expect((await eventsOf(id))[1]).toEqual({
			type: 'quantities',
			actor_name: 'Anna Berg',
			data: {
				changes: [
					{ productId: store.productId, from: 3, to: 1 },
					{ productId: second, from: 1, to: 0 }
				]
			}
		});
		expect((await read(number))!.orderedTotalOre).toBe(12_100);
		const sent = await platform.query<{ template: string; payload: object }>(
			'select template, payload from notifications where recipient = $1',
			[email]
		);
		expect(sent.rows).toEqual([
			{
				template: 'order-changed',
				payload: {
					number,
					totalOre: 6700,
					changes: [
						{ name: 'Oat milk', from: 3, to: 1 },
						{ name: 'Rye bread', from: 1, to: 0 }
					]
				}
			}
		]);
	});

	it('keeps free delivery when the order falls below the limit', async () => {
		const { id, number } = await twoLines({}, { feeOre: 0 });
		expect(await lower(anna, number, await seenOf(number), want(0))).toEqual({ status: 'done' });
		expect(await stored(id)).toMatchObject({ delivery_fee_ore: 0, total_ore: 1800 });
	});

	it('saves lower quantities of a packed order, and of one without an email', async () => {
		const { id, number } = await twoLines({ status: 'packed' });
		await platform.query('update orders set email = null where id = $1', [id]);
		expect(await lower(anna, number, await seenOf(number))).toEqual({ status: 'done' });
		expect((await read(number))!.status).toBe('packed');
	});

	it.each([
		['a raised quantity', () => want(4), 'invalid'],
		['a negative number', () => want(-1), 'invalid'],
		['half a piece', () => want(1.5), 'invalid'],
		['not a number', () => want(Number.NaN), 'invalid'],
		[
			'an unknown product',
			() => [...want(1), { productId: other.productId, quantity: 0 }],
			'invalid'
		],
		['all zero', () => want(0, 0), 'nothing-left'],
		['no change', () => want(3), 'unchanged']
	])('saves nothing of %s', async (_, quantities, status) => {
		const email = `${randomUUID()}@example.com`;
		const { id, number } = await twoLines({ email });
		const before = await stored(id);
		expect(await lower(anna, number, await seenOf(number), quantities())).toEqual({ status });
		expect(await stored(id)).toEqual(before);
		expect(await eventsOf(id)).toHaveLength(1);
		expect(await emailsTo(email)).toBe(0);
	});

	it('lowers nothing on an order that is out, delivered or cancelled', async () => {
		for (const status of ['out_for_delivery', 'delivered', 'cancelled'] as const) {
			const { id, number } = await twoLines({ status });
			const before = await stored(id);
			expect(await lower(anna, number, await seenOf(number))).toEqual({ status: 'not-allowed' });
			expect(await stored(id)).toEqual(before);
		}
	});

	it('saves once and sends one email when the same form is sent twice, at once', async () => {
		const email = 'twice@example.com';
		const { id, number } = await twoLines({ email });
		const seen = await seenOf(number);
		const outcomes = await Promise.all([lower(anna, number, seen), lower(anna, number, seen)]);
		expect(outcomes).toEqual([{ status: 'done' }, { status: 'done' }]);
		expect(await eventsOf(id)).toHaveLength(2);
		expect(await emailsTo(email)).toBe(1);
		// Other quantities from the same old page are not a repeat.
		expect(await lower(anna, number, seen, want(0))).toEqual({
			status: 'changed',
			by: 'Anna Berg'
		});
	});

	it('refuses a step sent with quantities that are not saved', async () => {
		const { id, number } = await twoLines();
		const seen = await seenOf(number);
		const step = { number, seen, to: 'packed' as const, quantities: want(2), now: new Date() };
		expect(await inStore((tx) => staff.move(tx, anna, step))).toEqual({ status: 'unsaved' });
		expect(await eventsOf(id)).toHaveLength(1);
	});

	it('lets one of two staff members save at once, and tells the other who did', async () => {
		for (let round = 0; round < 5; round++) {
			const { id, number } = await twoLines();
			const seen = await seenOf(number);
			const [first, last] = await Promise.all([
				lower(anna, number, seen, want(2)),
				lower(bo, number, seen, want(1))
			]);
			expect(await eventsOf(id)).toHaveLength(2);
			if (first.status === 'done') expect(last).toEqual({ status: 'changed', by: 'Anna Berg' });
			else {
				expect(first).toEqual({ status: 'changed', by: 'Bo Ek' });
				expect(last).toEqual({ status: 'done' });
			}
		}
	});

	it('lets one of staff saving and the customer cancelling act at once', async () => {
		const customerCancel = createCancel({ withTenant, addMessage });
		for (let round = 0; round < 5; round++) {
			const { id, number, token } = await twoLines();
			const seen = await seenOf(number);
			const [theirs, mine] = await Promise.all([
				customerCancel(
					store.tenantId,
					{ linkToken: token },
					{ viewer: null, now: new Date(), placedAfter: new Date(0) }
				),
				lower(anna, number, seen)
			]);
			// Lowering leaves the order new, so the customer may still cancel after it.
			expect(theirs).toBe('cancelled');
			if (mine.status === 'done') expect(await eventsOf(id)).toHaveLength(3);
			else {
				expect(mine).toEqual({ status: 'changed', by: null });
				expect(await eventsOf(id)).toHaveLength(2);
			}
		}
	});
});

describe('the list', () => {
	let shop: TestStore;
	const list = (input: Partial<Parameters<typeof staff.list>[2]> = {}) =>
		inStore(
			(tx) => staff.list(tx, anna, { tab: 'placed', search: '', page: 1, ...input }),
			shop.tenantId
		);

	beforeAll(async () => {
		shop = await addStore(platform, 'staff-list');
		await platform.query('delete from orders where tenant_id = $1', [shop.tenantId]);
	});

	it('finds by number, by name and by phone, and takes % and _ as they are', async () => {
		const first = await addOrder(platform, shop, { items: [] });
		const second = await addOrder(platform, shop, { status: 'packed' });
		const rename = (id: string, name: string, phone: string) =>
			platform.query('update orders set name = $2, phone = $3 where id = $1', [id, name, phone]);
		await rename(first.id, 'Åsa Öhman 100%_', '+46701234567');
		await rename(second.id, 'Nils Älv', '+46709999999');

		const found = async (search: string) => {
			const { counts, orders } = await list({ search });
			return { numbers: orders.map((order) => order.number), packed: counts.packed };
		};
		const only = { numbers: [first.number], packed: 0 };
		for (const search of ['070-123 45 67', '+46 70 123', '0046701234567', '1234567'])
			expect(await found(search), search).toEqual(only);
		for (const search of [first.number.toLowerCase(), 'åsa ö', 'ÖHMAN', '100%_', '%', '_'])
			expect(await found(search), search).toEqual(only);
		expect(await found('älv')).toEqual({ numbers: [], packed: 1 });
		expect(await found('\\')).toEqual({ numbers: [], packed: 0 });
	});

	it('shows 50 a page, new orders oldest first and others newest first', async () => {
		await platform.query('delete from orders where tenant_id = $1', [shop.tenantId]);
		for (const status of ['placed', 'delivered'] as const)
			for (let age = 0; age < 51; age++) await addOrder(platform, shop, { status, age });
		const first = await list();
		expect(first.counts).toMatchObject({ placed: 51, delivered: 51, packed: 0 });
		expect(first.orders).toHaveLength(50);
		expect(first.pages).toBe(2);
		expect((await list({ page: 2 })).orders).toHaveLength(1);
		expect((await list({ page: 99 })).page).toBe(2);
		const times = (orders: { placedAt: Date }[]) => orders.map((o) => o.placedAt.getTime());
		expect(times(first.orders)).toEqual(times(first.orders).sort((a, b) => a - b));
		const delivered = await list({ tab: 'delivered' });
		expect(times(delivered.orders)).toEqual(times(delivered.orders).sort((a, b) => b - a));
	});

	it('counts the orders that have come since it was read', async () => {
		const { newest } = await list();
		const arrivals = () => inStore((tx) => staff.arrivals(tx, anna, newest), shop.tenantId);
		expect(await arrivals()).toBe(0);
		await addOrder(platform, shop);
		await addOrder(platform, shop, { status: 'cancelled' });
		expect(await arrivals()).toBe(1);
	});
});
