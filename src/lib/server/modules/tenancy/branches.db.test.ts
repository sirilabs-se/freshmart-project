// defaultBranch(): the branch whose prices the shop shows (TEN-6).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createWithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { defaultBranch } from './branches.ts';

let platform: pg.Pool;
let app: pg.Pool;
let a: TestStore;
let b: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	[a, b] = [await addStore(platform, 'a'), await addStore(platform, 'b')];
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

describe('defaultBranch', () => {
	it("gives each store its own default branch, not another's or a second one", async () => {
		const withTenant = createWithTenant(app);
		await platform.query("insert into branches (tenant_id, name) values ($1, 'Second')", [
			a.tenantId
		]);
		for (const store of [a, b])
			expect(await withTenant(store.tenantId, defaultBranch)).toMatchObject({ id: store.branchId });
	});

	it('has a free delivery limit of 0 when the fee is 0, and keeps the saved one', async () => {
		const withTenant = createWithTenant(app);
		const limit = () => withTenant(b.tenantId, defaultBranch);
		const set = (fee: number, from: number | null) =>
			platform.query(
				'update branches set delivery_fee_ore = $2, free_delivery_from_ore = $3 where id = $1',
				[b.branchId, fee, from]
			);
		for (const from of [50000, null]) {
			await set(0, from);
			expect(await limit()).toMatchObject({ freeDeliveryFromOre: 0 });
			const { rows } = await platform.query<{ saved: number | null }>(
				'select free_delivery_from_ore as saved from branches where id = $1',
				[b.branchId]
			);
			expect(rows[0].saved).toBe(from);
		}
		for (const from of [50000, null]) {
			await set(4900, from);
			expect(await limit()).toMatchObject({ freeDeliveryFromOre: from });
		}
	});
});
