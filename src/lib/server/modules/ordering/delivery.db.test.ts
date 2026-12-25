// Delivering an order and correcting what was paid, as fm_app (ADM-3, PAY-2 to PAY-5).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { createWithTenant, type TenantTx, type WithTenant } from '#lib/server/db/tenant.ts';
import { addMessage } from '#lib/server/notifications/outbox.ts';
import type { OrderStatus, PaymentMethod } from '#lib/domain/order.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addOrder } from '../../../../../tests/db/order-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { cleanUp } from './clean-up.ts';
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

async function addStaff(name: string, role: 'staff' | 'owner'): Promise<Actor> {
	const { rows } = await platform.query<{ id: string }>(
		`insert into accounts (tenant_id, email, role) values ($1, $2, $3) returning id`,
		[store.tenantId, `${name.toLowerCase()}@example.com`, role]
	);
	names.set(rows[0].id, name);
	return { accountId: rows[0].id, role };
}

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	store = await addStore(platform, 'delivery');
	other = await addStore(platform, 'delivery-other');
	anna = await addStaff('Anna', 'staff');
	bo = await addStaff('Bo', 'owner');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const inStore = <T>(run: (tx: TenantTx) => Promise<T>, id = store.tenantId) => withTenant(id, run);
const read = async (number: string) => (await inStore((tx) => staff.order(tx, bo, number)))!;
const seenOf = async (number: string) => (await read(number)).lastEventId;

/** An order that is out: two of a product at 20 kronor, and a delivery fee of 49. */
async function out(
	{
		totalOre = 8900,
		status = 'out_for_delivery'
	}: { totalOre?: number; status?: OrderStatus } = {},
	placedAt = new Date('2026-05-01T10:00:00Z')
) {
	const added = await addOrder(platform, store, {
		status,
		items: [{ productId: store.productId, name: 'Oat milk', quantity: 2 }]
	});
	await platform.query(
		`update orders set placed_at = $2, subtotal_ore = 4000, total_ore = $3 where id = $1`,
		[added.id, placedAt, totalOre]
	);
	await platform.query(`update order_items set vat_percent = 6 where order_id = $1`, [added.id]);
	await platform.query(
		`insert into order_events (tenant_id, order_id, type, created_at) values ($1, $2, 'placed', $3)`,
		[store.tenantId, added.id, placedAt]
	);
	return added;
}

const stored = async (id: string) =>
	(
		await platform.query<Record<string, unknown>>(
			`select status, payment_status, payment_method, collected_ore, paid_at, collected_by,
			total_ore, vat_lines,
			(select array_agg(vat_percent) from order_items where order_id = orders.id) as percents
			from orders where id = $1`,
			[id]
		)
	).rows[0];
const eventsOf = async (id: string) =>
	(
		await platform.query<{ type: string; actor_name: string | null; data: object }>(
			'select type, actor_name, data from order_events where order_id = $1 order by id',
			[id]
		)
	).rows;

const deliver = (
	actor: Actor,
	number: string,
	seen: string | null,
	method: PaymentMethod = 'card',
	now = new Date()
) => inStore((tx) => staff.deliver(tx, actor, { number, seen, method, now }));
const correct = (
	actor: Actor,
	number: string,
	seen: string | null,
	method: PaymentMethod,
	comment = 'Paid in cash after all'
) =>
	inStore((tx) =>
		staff.correctPayment(tx, actor, { number, seen, method, comment, now: new Date() })
	);

describe('delivering', () => {
	it.each([
		['card', 10_049, 10_049],
		['cash', 10_049, 10_000],
		['card', 10_050, 10_050],
		['cash', 10_050, 10_100]
	] as const)('saves what %s takes of %i öre', async (method, totalOre, amountOre) => {
		const { id, number } = await out({ totalOre });
		const now = new Date('2026-05-02T12:00:00Z');
		expect(await deliver(anna, number, await seenOf(number), method, now)).toEqual({
			status: 'done'
		});
		expect(await stored(id)).toMatchObject({
			status: 'delivered',
			payment_status: 'paid',
			payment_method: method,
			collected_ore: amountOre,
			paid_at: now,
			collected_by: anna.accountId,
			total_ore: totalOre
		});
		expect((await eventsOf(id))[1]).toEqual({
			type: 'delivered',
			actor_name: 'Anna',
			data: { method, amountOre }
		});
	});

	// Food goes from 6 to 12 percent at the start of 2028, in Sweden.
	it.each([
		['2027-12-31T22:59:59Z', 6, 226],
		['2027-12-31T23:00:00Z', 12, 429]
	])('makes VAT final with the rates of %s, with the same total', async (moment, percent, vat) => {
		const { id, number } = await out({}, new Date('2027-12-30T10:00:00Z'));
		await deliver(anna, number, await seenOf(number), 'card', new Date(moment));
		expect(await stored(id)).toMatchObject({
			total_ore: 8900,
			percents: [percent],
			vat_lines: [
				{ percent, amountOre: 4000, vatOre: vat },
				{ percent: 25, amountOre: 4900, vatOre: 980 }
			]
		});
	});

	it('records one payment for a double click, and for a new try later', async () => {
		const { id, number } = await out();
		const seen = await seenOf(number);
		const both = await Promise.all([deliver(anna, number, seen), deliver(anna, number, seen)]);
		expect(both).toEqual([{ status: 'done' }, { status: 'done' }]);
		expect(await deliver(anna, number, seen)).toEqual({ status: 'done' });
		expect(await eventsOf(id)).toHaveLength(2);
		// Another method is not the same step again.
		expect(await deliver(anna, number, seen, 'cash')).toEqual({ status: 'changed', by: 'Anna' });
	});

	it('lets one of two staff members deliver, and tells the other', async () => {
		for (let round = 0; round < 5; round++) {
			const { id, number } = await out();
			const seen = await seenOf(number);
			const [first, second] = await Promise.all([
				deliver(anna, number, seen, 'card'),
				deliver(bo, number, seen, 'cash')
			]);
			const won = first.status === 'done' ? 'Anna' : 'Bo';
			expect([first, second]).toContainEqual({ status: 'done' });
			expect([first, second]).toContainEqual({ status: 'changed', by: won });
			expect(await eventsOf(id)).toHaveLength(2);
		}
	});

	it('lets one of delivering and cancelling win', async () => {
		for (let round = 0; round < 5; round++) {
			const { id, number } = await out();
			const seen = await seenOf(number);
			const [paid, cancelled] = await Promise.all([
				deliver(anna, number, seen),
				inStore((tx) => staff.cancel(tx, bo, { number, seen, reason: 'not_home', now: new Date() }))
			]);
			expect(await eventsOf(id)).toHaveLength(2);
			if (paid.status === 'done') {
				expect(cancelled).toEqual({ status: 'changed', by: 'Anna' });
				expect(await stored(id)).toMatchObject({ status: 'delivered', payment_status: 'paid' });
			} else {
				expect(paid).toEqual({ status: 'changed', by: 'Bo' });
				expect(await stored(id)).toMatchObject({ status: 'cancelled', payment_status: 'unpaid' });
			}
		}
	});

	it.each(['placed', 'packed', 'delivered', 'cancelled'] as const)(
		'is refused for an order that is %s',
		async (status) => {
			const { id, number } = await out({ status });
			expect(await deliver(anna, number, await seenOf(number))).toEqual({ status: 'not-allowed' });
			expect(await eventsOf(id)).toHaveLength(1);
		}
	);

	it('lists what is out by postcode and street', async () => {
		await platform.query('delete from orders where tenant_id = $1', [store.tenantId]);
		const far = await out();
		await platform.query(`update orders set postcode = '99999' where id = $1`, [far.id]);
		const near = await out();
		await out({ status: 'packed' });
		const list = await inStore((tx) => staff.deliveries(tx, anna));
		expect(list.map((order) => order.number)).toEqual([near.number, far.number]);
		expect(list[0]).toMatchObject({ totalOre: 8900, cashOre: 8900 });
		expect(list[0].lastEventId).toBe(await seenOf(near.number));
	});
});

describe('correcting a payment', () => {
	async function delivered(at = new Date('2026-05-02T12:00:00Z')) {
		const added = await out({ totalOre: 10_050 });
		await deliver(anna, added.number, await seenOf(added.number), 'card', at);
		return added;
	}

	it('changes method and amount, and keeps who, when and VAT', async () => {
		const { id, number } = await delivered();
		const before = await stored(id);
		const seen = await seenOf(number);
		expect(await correct(bo, number, seen, 'cash', ' Paid in cash after all ')).toEqual({
			status: 'done'
		});
		// Sent again, after a lost answer.
		expect(await correct(bo, number, seen, 'cash')).toEqual({ status: 'done' });
		expect(await stored(id)).toEqual({
			...before,
			payment_method: 'cash',
			collected_ore: 10_100
		});
		const events = await eventsOf(id);
		expect(events).toHaveLength(3);
		expect(events[2]).toEqual({
			type: 'payment_corrected',
			actor_name: 'Bo',
			data: {
				from: { method: 'card', amountOre: 10_050 },
				to: { method: 'cash', amountOre: 10_100 },
				comment: 'Paid in cash after all'
			}
		});
	});

	it('is for owners, for delivered orders, with a comment and another method', async () => {
		const { id, number } = await delivered();
		const seen = await seenOf(number);
		await expect(correct(anna, number, seen, 'cash')).rejects.toThrow('Only an owner');
		expect(await correct(bo, number, seen, 'cash', '  ')).toEqual({ status: 'invalid' });
		expect(await correct(bo, number, seen, 'cash', 'x'.repeat(501))).toEqual({
			status: 'invalid'
		});
		expect(await correct(bo, number, seen, 'card')).toEqual({ status: 'unchanged' });
		expect(await eventsOf(id)).toHaveLength(2);
		const open = await out();
		expect(await correct(bo, open.number, await seenOf(open.number), 'cash')).toEqual({
			status: 'not-allowed'
		});
	});

	it('leaves the clean-up counting from the day of delivery', async () => {
		const { id, number } = await delivered(new Date('2026-05-02T12:00:00Z'));
		await correct(bo, number, await seenOf(number), 'cash');
		await platform.query(
			`update order_events set created_at = '2027-05-02T12:00:00Z'
			where order_id = $1 and type = 'payment_corrected'`,
			[id]
		);
		// 13 months after the delivery, and only one after the correction: the contact details go.
		await inStore((tx) => cleanUp(tx, new Date('2027-06-01T12:00:00Z')));
		const { rows } = await platform.query('select phone from orders where id = $1', [id]);
		expect(rows[0]).toEqual({ phone: null });
	});
});

describe('another store', () => {
	it('cannot see, deliver or correct the orders', async () => {
		const open = await out();
		const done = await out();
		await deliver(anna, done.number, await seenOf(done.number));
		const there = <T>(run: (tx: TenantTx) => Promise<T>) => inStore(run, other.tenantId);
		const step = { seen: null, now: new Date(), method: 'cash' as const };

		expect(await there((tx) => staff.deliveries(tx, bo))).toEqual([]);
		expect(await there((tx) => staff.deliver(tx, bo, { ...step, number: open.number }))).toEqual({
			status: 'not-found'
		});
		expect(
			await there((tx) =>
				staff.correctPayment(tx, bo, { ...step, number: done.number, comment: 'x' })
			)
		).toEqual({ status: 'not-found' });
		expect(await stored(open.id)).toMatchObject({ status: 'out_for_delivery' });
		expect(await stored(done.id)).toMatchObject({ payment_method: 'card' });
	});
});
