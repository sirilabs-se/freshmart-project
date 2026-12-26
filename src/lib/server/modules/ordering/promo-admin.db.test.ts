// The owner's promo codes as fm_app (ADM-5): what a used code allows, locks and each store its own.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import type { PromoValues } from '#lib/domain/promo-form.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addOrder } from '../../../../../tests/db/order-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import {
	adminPromoCode,
	adminPromoCodes,
	deletePromoCode,
	savePromoCode,
	setPromoActive
} from './promo-admin.ts';
import { lockCodeOfCart } from './promo.ts';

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

const values = (code: string, more: Partial<PromoValues> = {}): PromoValues => ({
	code,
	percent: '10',
	firstDay: '',
	lastDay: '',
	firstOrderOnly: false,
	isActive: true,
	...more
});
const save = (
	id: string,
	version: number | null,
	typed: PromoValues,
	confirmed = false,
	store = a
) =>
	withTenant(store.tenantId, (tx) =>
		savePromoCode(tx, owner, { id, version, values: typed, confirmed })
	);
const remove = (id: string, store = a) =>
	withTenant(store.tenantId, (tx) => deletePromoCode(tx, owner, id));
const read = (id: string, store = a) =>
	withTenant(store.tenantId, (tx) => adminPromoCode(tx, id, new Date()));

async function added(code: string) {
	const id = randomUUID();
	expect(await save(id, null, values(code))).toEqual({ status: 'done', id });
	return id;
}

describe('promo codes', () => {
	it('are saved once, and each code once', async () => {
		const id = randomUUID();
		const typed = values('once');
		const outcomes = await Promise.all([save(id, null, typed), save(id, null, typed)]);
		expect(outcomes.map((outcome) => outcome.status)).toEqual(['done', 'done']);
		expect(await save(randomUUID(), null, typed)).toMatchObject({
			problems: { code: 'code-taken' }
		});
		await save(id, 1, values('once', { percent: '20' }));
		expect(await save(id, 1, values('once', { percent: '30' }))).toEqual({ status: 'changed' });
	});

	it('ask before giving 100 %', async () => {
		const id = randomUUID();
		const free = values('free', { percent: '100' });
		expect(await save(id, null, free)).toEqual({ status: 'confirm' });
		expect(await read(id)).toBeNull();
		expect((await save(id, null, free, true)).status).toBe('done');
	});

	it('count their orders, and once used can only be turned off and on', async () => {
		const id = await added('USED');
		for (const status of ['placed', 'cancelled'] as const) {
			const order = await addOrder(platform, a, { status });
			await platform.query(
				`update orders set promo_code = 'USED', promo_percent = 10 where id = $1`,
				[order.id]
			);
		}
		const list = await withTenant(a.tenantId, (tx) => adminPromoCodes(tx, new Date()));
		expect(list.find((row) => row.id === id)).toMatchObject({ orders: 2, cancelled: 1 });
		expect(await save(id, 1, values('USED', { percent: '90' }))).toEqual({ status: 'used' });
		expect(await remove(id)).toBe('used');
		await withTenant(a.tenantId, (tx) => setPromoActive(tx, owner, id, false));
		expect((await read(id))?.status).toBe('off');
		await withTenant(a.tenantId, (tx) => setPromoActive(tx, owner, id, true));
		expect((await read(id))?.status).toBe('works');
	});

	it('make carts lose a deleted code', async () => {
		const id = await added('GONE');
		await platform.query('update carts set promo_code_id = $1 where id = $2', [id, a.cartId]);
		expect(await remove(id)).toBe('done');
		const { rows } = await platform.query('select promo_code_id from carts where id = $1', [
			a.cartId
		]);
		expect(rows).toEqual([{ promo_code_id: null }]);
	});

	it('wait for an order that is being placed, and then count it', async () => {
		const id = await added('RACE');
		await platform.query('update carts set promo_code_id = $1 where id = $2', [id, a.cartId]);
		let deleted: Promise<string> | undefined;
		let changed: Promise<unknown> | undefined;
		await withTenant(a.tenantId, async (tx) => {
			await tx.execute(`select 1 from carts where id = '${a.cartId}' for update`);
			await lockCodeOfCart(tx, a.cartId);
			deleted = remove(id);
			changed = save(id, 1, values('RACE', { percent: '90' }));
			await new Promise((resolve) => setTimeout(resolve, 200));
			// Committed while the code is still locked, as the order's own transaction would be.
			const order = await addOrder(platform, a, {});
			await platform.query(
				`update orders set promo_code = 'RACE', promo_percent = 10 where id = $1`,
				[order.id]
			);
		});
		expect(await deleted).toBe('used');
		expect(await changed).toEqual({ status: 'used' });
	});

	it('of one store are not read or changed by another', async () => {
		const id = await added('MINE');
		expect(await read(id, b)).toBeNull();
		expect(await save(id, 1, values('MINE'), false, b)).toEqual({ status: 'not-found' });
		expect(await withTenant(b.tenantId, (tx) => setPromoActive(tx, owner, id, false))).toBe(false);
		await remove(id, b);
		expect((await read(id))?.status).toBe('works');
	});
});

describe('who may', () => {
	it('lets only an owner change anything', async () => {
		const id = randomUUID();
		const values = {
			code: 'NOPE',
			percent: '10',
			firstDay: '',
			lastDay: '',
			firstOrderOnly: false,
			isActive: true
		};
		for (const role of ['staff', 'customer'] as const) {
			const actor = { role };
			const changes: ((tx: TenantTx) => Promise<unknown>)[] = [
				(tx: TenantTx) => savePromoCode(tx, actor, { id, version: null, values, confirmed: false }),
				(tx: TenantTx) => setPromoActive(tx, actor, id, false),
				(tx: TenantTx) => deletePromoCode(tx, actor, id)
			];
			for (const change of changes)
				await expect(withTenant(a.tenantId, change)).rejects.toThrow('Only an owner');
		}
	});
});
