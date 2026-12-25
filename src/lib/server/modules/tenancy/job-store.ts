// What the nightly job needs to know about the store of a transaction.
import { and, eq, sql } from 'drizzle-orm';
import type { TenantTx } from '#lib/server/db/index.ts';
import { branches, tenantDomains, tenantSettings, tenants } from '#lib/server/db/schema/index.ts';

export async function jobStore(tx: TenantTx) {
	const current = sql`current_setting('app.tenant_id')::uuid`;
	// tenants and tenant_domains are platform tables, without row-level security.
	const [store] = await tx
		.select({
			slug: tenants.slug,
			status: tenants.status,
			locale: tenantSettings.defaultLocale,
			primaryHostname: tenantDomains.hostname
		})
		.from(tenants)
		.leftJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
		.leftJoin(
			tenantDomains,
			and(eq(tenantDomains.tenantId, tenants.id), eq(tenantDomains.isPrimary, true))
		)
		.where(eq(tenants.id, current));
	if (!store) throw new Error('No such store');
	const found = await tx.select({ id: branches.id }).from(branches);
	return {
		slug: store.slug,
		open: store.status === 'active',
		// The database default, for a store whose settings row is missing.
		locale: (store.locale ?? 'sv') as 'sv' | 'en',
		primaryHostname: store.primaryHostname,
		branchIds: found.map((branch) => branch.id)
	};
}
