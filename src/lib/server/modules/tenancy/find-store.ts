// Finds the store for a hostname (TEN-2). The store is not known yet, so the platform tables are
// read through readPlatform(); only the store's own settings go through withTenant().
import { and, eq, isNotNull } from 'drizzle-orm';
import type { PlatformReadTx, TenantTx } from '#lib/server/db/index.ts';
import { tenantDomains, tenantSettings, tenants } from '#lib/server/db/schema/index.ts';
import { hostPlace, normalizeHostname } from './hostname.ts';
import { createLookupCache } from './lookup-cache.ts';

export type Store = {
	id: string;
	slug: string;
	name: string;
	status: 'active' | 'suspended';
	defaultLocale: 'sv' | 'en';
	/** The verified primary domain, if the store has one. Other hostnames redirect to it. */
	primaryHostname: string | null;
};

type Access = {
	readPlatform: <T>(work: (tx: PlatformReadTx) => Promise<T>) => Promise<T>;
	withTenant: <T>(tenantId: string, work: (tx: TenantTx) => Promise<T>) => Promise<T>;
};

export type FindStore = ((hostname: string, platformDomain: string) => Promise<Store | null>) & {
	forget(storeId: string): void;
	/** Drops every kept "not found", when a store is new. */
	forgetMissing(): void;
};

export function createFindStore(
	access: Access,
	cacheOptions = { ttlMs: 60_000, maxEntries: 1000 }
): FindStore {
	const cache = createLookupCache<Store | null>(cacheOptions);
	const find = (hostname: string, platformDomain: string) => {
		const host = normalizeHostname(hostname);
		return cache(host, () => lookUp(access, host, platformDomain));
	};
	return Object.assign(find, {
		forget: (storeId: string) => cache.forget((store) => store?.id === storeId),
		forgetMissing: () => cache.forget((store) => store === null)
	});
}

async function lookUp(access: Access, host: string, platformDomain: string) {
	const place = hostPlace(host, platformDomain);
	if (place.kind !== 'store-slug' && place.kind !== 'own-domain') return null;

	const found = await access.readPlatform(async (tx) => {
		const columns = {
			id: tenants.id,
			slug: tenants.slug,
			name: tenants.name,
			status: tenants.status
		};
		const [tenant] =
			place.kind === 'store-slug'
				? await tx.select(columns).from(tenants).where(eq(tenants.slug, place.slug))
				: await tx
						.select(columns)
						.from(tenants)
						.innerJoin(tenantDomains, eq(tenantDomains.tenantId, tenants.id))
						.where(
							and(eq(tenantDomains.hostname, place.hostname), isNotNull(tenantDomains.verifiedAt))
						);
		if (!tenant) return null;
		const [primary] = await tx
			.select({ hostname: tenantDomains.hostname })
			.from(tenantDomains)
			.where(and(eq(tenantDomains.tenantId, tenant.id), eq(tenantDomains.isPrimary, true)));
		return { ...tenant, primaryHostname: primary?.hostname ?? null };
	});
	if (!found) return null;

	const [settings] = await access.withTenant(found.id, (tx) =>
		tx.select({ defaultLocale: tenantSettings.defaultLocale }).from(tenantSettings)
	);
	return {
		...found,
		status: found.status as Store['status'],
		// The database default, for a store whose settings row is missing.
		defaultLocale: (settings?.defaultLocale ?? 'sv') as Store['defaultLocale']
	} satisfies Store;
}
