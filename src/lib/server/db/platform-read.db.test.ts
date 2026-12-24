// readPlatform(): read-only, no store data, and not a TenantTx.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import type pg from 'pg';
import { appPool, failure, platformPool } from '../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../tests/db/stores.ts';
import { createReadPlatform, type PlatformReadTx } from './platform-read.ts';
import { branches, tenants } from './schema/index.ts';
import { createWithTenant, type TenantTx } from './tenant.ts';

let platform: pg.Pool;
let app: pg.Pool;
let store: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	store = await addStore(platform, 'read');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

describe('readPlatform', () => {
	it('reads the platform tables as fm_app, and sees no store data', async () => {
		const seen = await createReadPlatform(app)(async (tx) => ({
			user: (await tx.execute<{ user: string }>(sql`select current_user as user`)).rows[0].user,
			slugs: (await tx.select({ slug: tenants.slug }).from(tenants)).map((t) => t.slug),
			branches: await tx.select().from(branches)
		}));
		expect(seen.user).toBe('fm_app');
		expect(seen.slugs).toContain(store.slug);
		expect(seen.branches).toEqual([]);
	});

	it('cannot write, even where fm_app may', async () => {
		const message = await failure(
			createReadPlatform(app)((tx) =>
				tx.execute(sql`insert into branches (tenant_id, name) values (${store.tenantId}, 'x')`)
			)
		);
		expect(message).toBe('cannot execute INSERT in a read-only transaction');
	});

	it('does not fit TenantTx, and TenantTx does not fit it', async () => {
		const needsStore = async (tx: TenantTx) => (await tx.select().from(branches)).length;
		const needsPlatform = async (tx: PlatformReadTx) => (await tx.select().from(tenants)).length;

		// @ts-expect-error A platform read has no store set.
		expect(await createReadPlatform(app)(needsStore)).toBe(0);
		// @ts-expect-error A store transaction is not the platform read.
		expect(await createWithTenant(app)(store.tenantId, needsPlatform)).toBeGreaterThan(0);
	});
});
