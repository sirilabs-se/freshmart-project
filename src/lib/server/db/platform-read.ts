// The second way in: read-only access to the platform tables before the store is known.
// See docs/architecture.md, Keeping stores apart.
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';

declare const platformRead: unique symbol;

type PlainTx = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

/**
 * A read-only transaction as `fm_app` with no store set. It sees `tenants` and
 * `tenant_domains`, and no store data. It does not fit `TenantTx`, and `TenantTx` does not fit it.
 */
export type PlatformReadTx = PlainTx & { readonly [platformRead]: true };

export type ReadPlatform = <T>(work: (tx: PlatformReadTx) => Promise<T>) => Promise<T>;

/** Makes `readPlatform()` for a pool that connects as `fm_app`. */
export function createReadPlatform(pool: pg.Pool): ReadPlatform {
	const db = drizzle(pool);
	return (work) => db.transaction((tx) => work(tx as PlatformReadTx), { accessMode: 'read only' });
}
