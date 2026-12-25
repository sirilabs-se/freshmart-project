// The receipt's values and its email, made by a delivery, as fm_app (PAY-6).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import type { PaymentMethod } from '#lib/domain/order.ts';
import { sellerOf, type Seller } from '#lib/domain/receipt.ts';
import { createWithTenant, type TenantTx, type WithTenant } from '#lib/server/db/tenant.ts';
import { messageStore, storeSettings } from '#lib/server/modules/tenancy/index.ts';
import { addMessage } from '#lib/server/notifications/outbox.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addCategory, addProduct } from '../../../../../tests/db/catalogue-data.ts';
import { addOrder } from '../../../../../tests/db/order-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { receiptOf } from './receipt.ts';
import { createStaffOrders, type Actor } from './staff.ts';

// The other modules' index reads this setting of the app. Their pool is never used here.
vi.mock('$app/env/private', () => ({ DATABASE_APP_URL: '' }));

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let store: TestStore;
let bread: string;
let other: TestStore;
let anna: Actor;
let owner: Actor;

const storeSeller = async (tx: TenantTx) =>
	sellerOf((await messageStore(tx)).name, await storeSettings(tx));
const staff = createStaffOrders({
	nameOf: () => Promise.resolve('Anna'),
	addMessage,
	storeSeller
});

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	store = await addStore(platform, 'receipt');
	other = await addStore(platform, 'receipt-other');
	const add = async (role: 'staff' | 'owner'): Promise<Actor> => {
		const { rows } = await platform.query<{ id: string }>(
			'insert into accounts (tenant_id, email, role) values ($1, $2, $3) returning id',
			[store.tenantId, `${role}@example.com`, role]
		);
		return { accountId: rows[0].id, role };
	};
	const category = await addCategory(platform, store, { slug: 'bakery', name: 'Bakery' });
	const product = { slug: 'bread', name: 'Bread', categoryId: category };
	bread = (await addProduct(platform, store, product)).productId;
	anna = await add('staff');
	owner = await add('owner');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const setStore = (legalName: string | null, orgNumber: string | null) =>
	platform.query(
		'update tenant_settings set legal_name = $2, org_number = $3 where tenant_id = $1',
		[store.tenantId, legalName, orgNumber]
	);
const inStore = <T>(run: (tx: TenantTx) => Promise<T>, id = store.tenantId) => withTenant(id, run);
const seenOf = async (number: string) =>
	(await inStore((tx) => staff.order(tx, owner, number)))!.lastEventId;

/** An order that is out, with one missing product, and sums that match its lines. */
async function out({ unit = 2000, discount = 0, delivery = 4900, email = 'c@example.com' } = {}) {
	const added = await addOrder(platform, store, {
		status: 'out_for_delivery',
		email,
		items: [{ productId: store.productId, name: 'Oat milk', quantity: 2 }]
	});
	await platform.query('update order_items set unit_price_ore = $2 where order_id = $1', [
		added.id,
		unit
	]);
	await platform.query(
		`insert into order_items (tenant_id, order_id, product_id, name, size_text, unit_price_ore,
			vat_class, vat_percent, quantity_ordered, quantity)
		values ($1, $2, $3, 'Missing bread', '1 kg', 3000, 'food', 12, 1, 0)`,
		[store.tenantId, added.id, bread]
	);
	await platform.query(
		`update orders set subtotal_ore = $2, discount_ore = $3, delivery_fee_ore = $4,
			total_ore = $5, promo_code = $6, promo_percent = $7 where id = $1`,
		[
			added.id,
			unit * 2,
			discount,
			delivery,
			unit * 2 - discount + delivery,
			discount ? 'SAVE' : null,
			discount ? 10 : null
		]
	);
	await platform.query(
		"insert into order_events (tenant_id, order_id, type, created_at) values ($1, $2, 'placed', now())",
		[store.tenantId, added.id]
	);
	return added;
}

const deliver = async (number: string, method: PaymentMethod = 'card', now = new Date()) => {
	const seen = await seenOf(number);
	return inStore((tx) => staff.deliver(tx, anna, { number, seen, method, now }));
};
const receipt = (id: string, tenant = store.tenantId) =>
	inStore((tx) => receiptOf(tx, { id }, storeSeller), tenant);
const emails = async (number: string) =>
	(
		await platform.query<{ recipient: string; locale: string; payload: Record<string, unknown> }>(
			`select recipient, locale, payload from notifications
			where template = 'order-receipt' and payload->>'number' = $1`,
			[number]
		)
	).rows;

describe('the receipt', () => {
	it.each([
		['49 öre in cash', { unit: 2000, delivery: 4949 }, 'cash', -49],
		['50 öre in cash', { unit: 2000, delivery: 4950 }, 'cash', 50],
		['a promo code', { discount: 500 }, 'card', 0],
		['free delivery', { delivery: 0 }, 'cash', 0]
	] as const)('adds up with %s', async (_case, sums, method, rounding) => {
		const { id, number } = await out(sums);
		await deliver(number, method);
		const found = (await receipt(id))!;
		expect(found.vatLines.reduce((sum, line) => sum + line.amountOre, 0)).toBe(found.totalOre);
		expect(found.subtotalOre - found.discountOre + found.deliveryOre).toBe(found.totalOre);
		expect(found.items.reduce((sum, item) => sum + item.totalOre, 0)).toBe(found.subtotalOre);
		expect(found.items.map((item) => item.name)).toEqual(['Oat milk']);
		expect(found.roundingOre).toBe(rounding);
		expect(found.totalOre + found.roundingOre).toBe(found.paidOre);
	});

	it('is emailed once, also after a new try, with the values of the page', async () => {
		await setStore('Shop AB', '556000-0000');
		const { id, number } = await out();
		const seen = await seenOf(number);
		const step = { number, seen, method: 'cash' as const, now: new Date() };
		await Promise.all([1, 2].map(() => inStore((tx) => staff.deliver(tx, anna, step))));
		await inStore((tx) => staff.deliver(tx, anna, step));

		const sent = await emails(number);
		expect(sent).toHaveLength(1);
		const found = await receipt(id);
		const { deliveredAt, correctedAt, ...values } = found!;
		expect(correctedAt).toBeNull();
		expect(sent[0]).toEqual({
			recipient: 'c@example.com',
			locale: 'en',
			payload: { ...values, deliveredAt: deliveredAt.toISOString() }
		});
	});

	it('is not emailed for a cancelled order, or without an address', async () => {
		const cancelled = await out();
		const seen = await seenOf(cancelled.number);
		await inStore((tx) =>
			staff.cancel(tx, anna, {
				number: cancelled.number,
				seen,
				reason: 'not_home',
				now: new Date()
			})
		);
		const silent = await out();
		await platform.query('update orders set email = null where id = $1', [silent.id]);
		await deliver(silent.number);
		expect(await emails(cancelled.number)).toEqual([]);
		expect(await emails(silent.number)).toEqual([]);
		expect(await receipt(cancelled.id)).toBeNull();
	});

	it('has the VAT rate of the day of delivery', async () => {
		const { id, number } = await out();
		await deliver(number, 'card', new Date('2028-03-01T12:00:00Z'));
		expect((await receipt(id))!.vatLines.map((line) => line.percent)).toEqual([12, 25]);
	});

	it("keeps the store's details of the day of delivery; an older order has today's", async () => {
		await setStore('Shop AB', '556000-0000');
		const { id, number } = await out();
		await deliver(number);
		const older = await addOrder(platform, store, { status: 'delivered' });
		await platform.query(
			`update orders set payment_method = 'card', collected_ore = total_ore, paid_at = now()
			where id = $1`,
			[older.id]
		);
		await setStore('New name AB', null);

		const seller = async (order: string): Promise<Seller> => (await receipt(order))!.seller;
		expect(await seller(id)).toMatchObject({ legalName: 'Shop AB', orgNumber: '556000-0000' });
		expect(await seller(older.id)).toMatchObject({ legalName: 'New name AB', orgNumber: null });
	});

	it('is made without a legal name, which never stops a delivery', async () => {
		await setStore(null, null);
		const { id, number } = await out();
		expect(await deliver(number)).toEqual({ status: 'done' });
		expect((await receipt(id))!.seller).toMatchObject({
			legalName: expect.stringMatching(/^Store receipt-/) as string,
			orgNumber: null
		});
	});

	it('shows a corrected payment and its day, without a new email', async () => {
		const { id, number } = await out();
		await deliver(number, 'card');
		const seen = await seenOf(number);
		const now = new Date('2026-06-01T12:00:00Z');
		await inStore((tx) =>
			staff.correctPayment(tx, owner, { number, seen, method: 'cash', comment: 'Notes', now })
		);
		expect(await receipt(id)).toMatchObject({ method: 'cash', correctedAt: now });
		expect(await emails(number)).toHaveLength(1);
	});

	it('is not shown to another store', async () => {
		const { id, number } = await out();
		await deliver(number);
		expect(await receipt(id, other.tenantId)).toBeNull();
	});
});
