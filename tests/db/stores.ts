// Stores with data, prepared as fm_platform, for the integration and browser tests.
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import {
	branches,
	deliveryAreas,
	tenantDomains,
	tenantSettings,
	tenants
} from '#lib/server/db/schema/index.ts';

export type TestStore = {
	tenantId: string;
	slug: string;
	name: string;
	branchId: string;
	deliveryAreaId: string;
};

/**
 * Adds a store with settings, an unverified domain `<slug>.example.se`, a default branch and one
 * delivery area. The slug is the label with a random ending, so each test file has its own stores.
 */
export async function addStore(platform: pg.Pool, label: string): Promise<TestStore> {
	const db = drizzle(platform);
	const slug = `${label}-${randomUUID().slice(0, 8)}`;
	return db.transaction(async (tx) => {
		const [tenant] = await tx
			.insert(tenants)
			.values({ slug, name: `Store ${slug}` })
			.returning();
		await tx.insert(tenantDomains).values({ tenantId: tenant.id, hostname: `${slug}.example.se` });
		await tx.insert(tenantSettings).values({ tenantId: tenant.id, orderPrefix: 'FM' });
		const [branch] = await tx
			.insert(branches)
			.values({ tenantId: tenant.id, name: `Branch ${label}`, isDefault: true })
			.returning();
		const [area] = await tx
			.insert(deliveryAreas)
			.values({ tenantId: tenant.id, branchId: branch.id, postcodePrefix: '123' })
			.returning();
		return {
			tenantId: tenant.id,
			slug,
			name: tenant.name,
			branchId: branch.id,
			deliveryAreaId: area.id
		};
	});
}
