// withTenant(): the store is set for one transaction only, and TenantTx cannot be faked.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { appPool, platformPool } from '../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../tests/db/stores.ts';
import { branches } from './schema/index.ts';
import { createWithTenant, type TenantTx } from './tenant.ts';

let platform: pg.Pool;
let a: TestStore;
let b: TestStore;

beforeAll(async () => {
	platform = platformPool();
	a = await addStore(platform, 'a');
	b = await addStore(platform, 'b');
});
afterAll(async () => {
	await platform.end();
});

const backendPid = async (db: { execute: TenantTx['execute'] }) =>
	(await db.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)).rows[0].pid;

describe('one connection', () => {
	let pool: pg.Pool;
	beforeAll(() => {
		pool = appPool(1);
	});
	afterAll(async () => {
		await pool.end();
	});

	/** Branches and the store setting seen on the pool's only connection, outside withTenant(). */
	async function afterwards() {
		const { rows } = await pool.query<{ pid: number; tenant: string; branches: string }>(
			"select pg_backend_pid() as pid, current_setting('app.tenant_id', true) as tenant, " +
				'(select count(*) from branches) as branches'
		);
		return rows[0];
	}

	it('runs as fm_app with the store set, and shows no rows afterwards', async () => {
		const withTenant = createWithTenant(pool);
		const inside = await withTenant(a.tenantId, async (tx) => ({
			pid: await backendPid(tx),
			user: (await tx.execute<{ user: string }>(sql`select current_user as user`)).rows[0].user,
			branches: (await tx.select().from(branches)).map((row) => row.tenantId)
		}));
		expect(inside.user).toBe('fm_app');
		expect(inside.branches).toEqual([a.tenantId]);
		expect(await afterwards()).toEqual({ pid: inside.pid, tenant: '', branches: '0' });
	});

	it('shows no rows after an error inside', async () => {
		const withTenant = createWithTenant(pool);
		let pid = 0;
		await expect(
			withTenant(a.tenantId, async (tx) => {
				pid = await backendPid(tx);
				throw new Error('Something went wrong');
			})
		).rejects.toThrow('Something went wrong');
		expect(await afterwards()).toEqual({ pid, tenant: '', branches: '0' });
	});
});

describe('two stores at the same time', () => {
	let pool: pg.Pool;
	beforeAll(() => {
		pool = appPool(2);
	});
	afterAll(async () => {
		await pool.end();
	});

	it('do not mix', async () => {
		const withTenant = createWithTenant(pool);
		// Each call waits until both have set their store, so the two transactions overlap.
		let arrived = 0;
		let bothIn: () => void = () => {};
		const bothInside = new Promise<void>((resolve) => (bothIn = resolve));
		const read = (store: TestStore) =>
			withTenant(store.tenantId, async (tx) => {
				if (++arrived === 2) bothIn();
				await bothInside;
				return {
					pid: await backendPid(tx),
					branches: (await tx.select().from(branches)).map((row) => row.tenantId)
				};
			});

		const [seenByA, seenByB] = await Promise.all([read(a), read(b)]);
		expect(seenByA.pid).not.toBe(seenByB.pid);
		expect(seenByA.branches).toEqual([a.tenantId]);
		expect(seenByB.branches).toEqual([b.tenantId]);
	});
});

describe('TenantTx', () => {
	it('is not a plain Drizzle transaction or the pool', async () => {
		const pool = appPool(1);
		try {
			const db = drizzle(pool);
			const countBranches = async (tx: TenantTx) => (await tx.select().from(branches)).length;

			// @ts-expect-error The pool has no store set.
			expect(await countBranches(db)).toBe(0);
			await db.transaction(async (tx) => {
				// @ts-expect-error A plain transaction has no store set.
				expect(await countBranches(tx)).toBe(0);
			});
			expect(await createWithTenant(pool)(a.tenantId, countBranches)).toBe(1);
		} finally {
			await pool.end();
		}
	});
});
