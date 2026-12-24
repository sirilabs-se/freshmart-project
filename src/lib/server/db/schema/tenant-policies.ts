// The two policies every T table has (docs/architecture.md, Keeping stores apart).
// Drizzle Kit also turns on row-level security for a table with policies. `force row level
// security` and the rights are added by hand to the migration, because Drizzle Kit does not
// generate them.
import { sql } from 'drizzle-orm';
import { pgPolicy, pgRole } from 'drizzle-orm/pg-core';

// Created by scripts/db/setup.ts, not by migrations.
export const fmApp = pgRole('fm_app').existing();
export const fmPlatform = pgRole('fm_platform').existing();

const currentTenant = sql`tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid`;

/** Both policies for a T table: fm_app sees one store, fm_platform sees all. */
export function tenantPolicies() {
	return [
		pgPolicy('tenant_isolation', {
			for: 'all',
			to: fmApp,
			using: currentTenant,
			withCheck: currentTenant
		}),
		pgPolicy('platform_access', {
			for: 'all',
			to: fmPlatform,
			using: sql`true`,
			withCheck: sql`true`
		})
	];
}
