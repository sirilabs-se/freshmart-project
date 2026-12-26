// The list of every store. It holds no customer, order or amount: only how many orders there were.
import { and, count, eq, gte, isNotNull, ne } from 'drizzle-orm';
import { recentOrdersMs } from '#lib/domain/retention.ts';
import { orders, tenantDomains, tenants } from '#lib/server/db/schema/index.ts';
import type { WithPlatform } from '#lib/server/db/with-platform.ts';
import type { PlatformAdmin } from './sessions.ts';

export type StoreRow = {
	name: string;
	/** The hostname the store is reached at. */
	address: string;
	status: 'active' | 'suspended';
	/** Orders placed in the last 30 days, cancelled ones not counted. */
	orders: number;
};

export type StoreQuery = {
	/** Part of a name or an address; empty for every store. */
	search: string;
	locale: 'sv' | 'en';
	/** The address of a store from its own domain, if it has one, and its slug. */
	addressOf: (primaryHostname: string | null, slug: string) => string;
	now: Date;
};

export function createStoreList(withPlatform: WithPlatform) {
	return async function stores(admin: PlatformAdmin, query: StoreQuery): Promise<StoreRow[]> {
		if (!admin?.adminId) throw new Error('Only a platform admin may list the stores');
		const since = new Date(query.now.getTime() - recentOrdersMs);
		const rows = await withPlatform((tx) => {
			const recent = tx
				.select({ tenantId: orders.tenantId, count: count().as('order_count') })
				.from(orders)
				.where(and(gte(orders.placedAt, since), ne(orders.status, 'cancelled')))
				.groupBy(orders.tenantId)
				.as('recent');
			return tx
				.select({
					slug: tenants.slug,
					name: tenants.name,
					status: tenants.status,
					primary: tenantDomains.hostname,
					orders: recent.count
				})
				.from(tenants)
				.leftJoin(
					tenantDomains,
					and(
						eq(tenantDomains.tenantId, tenants.id),
						eq(tenantDomains.isPrimary, true),
						isNotNull(tenantDomains.verifiedAt)
					)
				)
				.leftJoin(recent, eq(recent.tenantId, tenants.id));
		});

		const lower = (text: string) => text.toLocaleLowerCase(query.locale);
		const sought = lower(query.search.trim());
		const { compare } = new Intl.Collator(query.locale);
		return rows
			.map((row) => ({
				name: row.name,
				address: query.addressOf(row.primary, row.slug),
				status: row.status as StoreRow['status'],
				orders: row.orders ?? 0
			}))
			.filter((row) => lower(row.name).includes(sought) || lower(row.address).includes(sought))
			.sort((a, b) => compare(a.name, b.name) || compare(a.address, b.address));
	};
}
