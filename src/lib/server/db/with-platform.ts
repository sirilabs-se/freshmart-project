// The way in for platform admin, as fm_platform, which sees every store. Only the module
// `platform` may use it; `tenancy` and `catalogue` take its type alone (.dependency-cruiser.js).
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createPlatformDb, type PlatformDb } from './platform-pool.ts';

declare const platformTx: unique symbol;

type PlainTx = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

/**
 * A transaction as `fm_platform`. Only `withPlatform()` hands one out. It does not fit
 * `TenantTx`, and `TenantTx` does not fit it.
 */
export type PlatformTx = PlainTx & { readonly [platformTx]: true };

export type WithPlatform = <T>(work: (tx: PlatformTx) => Promise<T>) => Promise<T>;

export function createWithPlatform(db: PlatformDb): WithPlatform {
	return (work) => db.transaction((tx) => work(tx as PlatformTx));
}

let onPool: Promise<WithPlatform> | undefined;

async function open(): Promise<WithPlatform> {
	// Read at first use: `npm run platform:admin` loads this file with plain Node, which has no
	// SvelteKit, and makes its own pool.
	const { DATABASE_PLATFORM_URL } = await import('$app/env/private');
	return createWithPlatform(createPlatformDb(DATABASE_PLATFORM_URL).db);
}

/** The app's `withPlatform()`. */
export const withPlatform: WithPlatform = async (work) => (await (onPool ??= open()))(work);
