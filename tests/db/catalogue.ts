// What PostgreSQL's own catalogue says about the tables, for the catalogue and isolation tests.
import type pg from 'pg';

// Platform tables, listed by name: they have no store, or (tenant_domains) are read before the
// store is known. Every other table must have tenant_id and is a T table (docs/agents/RULES.md).
export const platformTables = [
	'tenants',
	'tenant_domains',
	'vat_rates',
	'rate_limits',
	'job_runs',
	'platform_admins',
	'platform_sessions'
];

export type CatalogueTable = {
	table: string;
	hasTenantId: boolean;
	tenantIdNotNull: boolean;
	rls: boolean;
	forced: boolean;
};

/** Every table in a schema, with what the checks need to know. */
export async function tablesIn(db: pg.Client | pg.Pool, schema: string) {
	const { rows } = await db.query<CatalogueTable>(
		`select c.relname as table, a.attname is not null as "hasTenantId",
			coalesce(a.attnotnull, false) as "tenantIdNotNull",
			c.relrowsecurity as rls, c.relforcerowsecurity as forced
		from pg_class c
			join pg_namespace n on n.oid = c.relnamespace
			left join pg_attribute a
				on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
		where n.nspname = $1 and c.relkind in ('r', 'p')
		order by c.relname`,
		[schema]
	);
	return rows;
}

/** The T tables in a schema: every table with tenant_id that is not a platform table. */
export async function tenantTablesIn(db: pg.Client | pg.Pool, schema: string) {
	return (await tablesIn(db, schema))
		.filter((t) => t.hasTenantId && !platformTables.includes(t.table))
		.map((t) => t.table);
}
