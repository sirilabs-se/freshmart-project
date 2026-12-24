// The only way to reach store data. Modules import withTenant() and TenantTx from here.
import pg from 'pg';
import { DATABASE_APP_URL } from '$app/env/private';
import { createWithTenant, type WithTenant } from './tenant.ts';

export type { TenantTx } from './tenant.ts';

let cached: WithTenant | undefined;

/** Runs `work` in a transaction as `fm_app` that sees only the store `tenantId`. */
export const withTenant: WithTenant = (tenantId, work) => {
	if (!cached) {
		if (!DATABASE_APP_URL)
			throw new Error('DATABASE_APP_URL is not set. Copy .env.example to .env.');
		const pool = new pg.Pool({
			connectionString: DATABASE_APP_URL,
			// Fail after 5 seconds, rather than wait forever, when every connection is busy.
			connectionTimeoutMillis: 5000
		});
		// An idle connection that breaks must not stop the app. Logs hold no personal data.
		pool.on('error', (error) => console.error(`Database pool: ${error.message}`));
		cached = createWithTenant(pool);
	}
	return cached(tenantId, work);
};
