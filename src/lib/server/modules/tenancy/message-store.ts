// What a store's messages say about it.
import { eq, sql } from 'drizzle-orm';
import type { PlatformReadTx, TenantTx } from '#lib/server/db/index.ts';
import { tenantSettings, tenants } from '#lib/server/db/schema/index.ts';

/** The name, colours and reply address of the transaction's store. */
export async function messageStore(tx: TenantTx) {
	const [row] = await tx
		.select({
			name: tenants.name,
			contactEmail: tenantSettings.contactEmail,
			brandColor: tenantSettings.brandColor,
			accentColor: tenantSettings.accentColor
		})
		.from(tenants)
		.leftJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
		// tenants is a platform table, without row-level security.
		.where(eq(tenants.id, sql`current_setting('app.tenant_id')::uuid`));
	if (!row) throw new Error('No such store');
	return row;
}

/** Every store, for the development pages and, later, the nightly job. */
export function listStores(tx: PlatformReadTx) {
	return tx
		.select({ id: tenants.id, slug: tenants.slug, name: tenants.name })
		.from(tenants)
		.orderBy(tenants.slug);
}
