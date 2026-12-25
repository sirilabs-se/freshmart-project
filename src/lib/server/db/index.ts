// The only ways to the database for app code: withTenant() for store data, and readPlatform()
// for the platform tables before the store is known. The pool is not exported.
import pg from 'pg';
import { DATABASE_APP_URL } from '$app/env/private';
import { createJobTables, type JobTables } from './job-runs.ts';
import { createReadPlatform, type ReadPlatform } from './platform-read.ts';
import { createWithTenant, type WithTenant } from './tenant.ts';

export type { TenantTx } from './tenant.ts';
export type { PlatformReadTx } from './platform-read.ts';

let pool: pg.Pool | undefined;

/** The pool as fm_app, made at first use, so that the build does not connect. */
function appPool(): pg.Pool {
	if (!pool) {
		pool = new pg.Pool({
			connectionString: DATABASE_APP_URL,
			// Fail after 5 seconds, rather than wait forever, when every connection is busy.
			connectionTimeoutMillis: 5000
		});
		// An idle connection that breaks must not stop the app. Logs hold no personal data.
		pool.on('error', (error) => console.error(`Database pool: ${error.message}`));
	}
	return pool;
}

let withTenantOnPool: WithTenant | undefined;
let readPlatformOnPool: ReadPlatform | undefined;

/** Runs `work` in a transaction as `fm_app` that sees only the store `tenantId`. */
export const withTenant: WithTenant = (tenantId, work) =>
	(withTenantOnPool ??= createWithTenant(appPool()))(tenantId, work);

/** Runs `work` in a read-only transaction as `fm_app` with no store set. */
export const readPlatform: ReadPlatform = (work) =>
	(readPlatformOnPool ??= createReadPlatform(appPool()))(work);

let jobTablesOnPool: JobTables | undefined;

/** What the nightly job writes outside the stores (job-runs.ts). */
export const jobTables = () => (jobTablesOnPool ??= createJobTables(appPool()));
