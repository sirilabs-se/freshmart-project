// The transaction that store data is reached through. See docs/architecture.md, Keeping stores apart.
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';

declare const tenantTx: unique symbol;

type PlainTx = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

/**
 * A transaction as `fm_app` with one store set. Only `withTenant()` hands one out: the pool
 * and a plain Drizzle transaction do not fit this type, so a call without a store is a type error.
 */
export type TenantTx = PlainTx & { readonly [tenantTx]: true };

export type WithTenant = <T>(tenantId: string, work: (tx: TenantTx) => Promise<T>) => Promise<T>;

/**
 * Makes `withTenant()` for a pool that connects as `fm_app`. Each call opens a transaction and
 * sets `app.tenant_id` for that transaction only, so the connection forgets the store afterwards.
 */
export function createWithTenant(pool: pg.Pool): WithTenant {
	const db = drizzle(pool);
	return (tenantId, work) =>
		db.transaction(async (tx) => {
			await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
			return work(tx as TenantTx);
		});
}
