// Reads PostgreSQL's own catalogue, so a table that misses a safeguard is named even if
// nobody wrote an isolation test for it. Rules: docs/data-model.md, Conventions.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { platformTables, tablesIn } from '../../../../tests/db/catalogue.ts';
import { connectOwner } from '../../../../tests/db/connections.ts';

// The condition as PostgreSQL prints it back.
const currentTenant =
	"(tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)";
const expectedPolicies: Record<string, string> = {
	tenant_isolation: `PERMISSIVE ALL to fm_app using ${currentTenant} with check ${currentTenant}`,
	platform_access: 'PERMISSIVE ALL to fm_platform using true with check true'
};

/** Every problem with the tables in a schema, as "table: problem". Empty when all is well. */
async function tenantTableProblems(db: pg.Client, schema: string): Promise<string[]> {
	const problems: string[] = [];

	// Every table that is not a platform table must be a T table.
	const tables = (await tablesIn(db, schema)).filter((t) => !platformTables.includes(t.table));
	for (const { table, hasTenantId, tenantIdNotNull } of tables) {
		if (!hasTenantId) problems.push(`${table}: has no tenant_id and is not a platform table`);
		else if (!tenantIdNotNull) problems.push(`${table}: tenant_id may be empty`);
	}

	const withTenantId = tables.filter((t) => t.hasTenantId);
	const tenantTables = new Set(withTenantId.map((t) => t.table));
	for (const { table, rls, forced } of withTenantId) {
		if (!rls) problems.push(`${table}: row-level security is off`);
		if (!forced) problems.push(`${table}: row-level security is not forced`);
	}

	const { rows: policies } = await db.query<{ table: string; name: string; text: string }>(
		`select tablename as table, policyname as name,
			concat(permissive, ' ', cmd, ' to ', array_to_string(roles, ','),
				' using ', qual, ' with check ', with_check) as text
		from pg_policies where schemaname = $1`,
		[schema]
	);
	for (const table of tenantTables) {
		const own = policies.filter((p) => p.table === table);
		for (const [name, text] of Object.entries(expectedPolicies)) {
			const found = own.find((p) => p.name === name);
			if (!found) problems.push(`${table}: no policy ${name}`);
			else if (found.text !== text) problems.push(`${table}: policy ${name} is "${found.text}"`);
		}
		for (const extra of own.filter((p) => !(p.name in expectedPolicies)))
			problems.push(`${table}: unexpected policy ${extra.name}`);
	}

	const { rows: uniques } = await db.query<{
		table: string;
		index: string;
		primary: boolean;
		columns: string;
	}>(
		`select t.relname as table, i.relname as index, x.indisprimary as primary,
			(select string_agg(coalesce(a.attname, '(expression)'), ',' order by k.ord)
				from unnest(x.indkey::int2[]) with ordinality k(attnum, ord)
				left join pg_attribute a on a.attrelid = x.indrelid and a.attnum = k.attnum) as columns
		from pg_index x
			join pg_class i on i.oid = x.indexrelid
			join pg_class t on t.oid = x.indrelid
			join pg_namespace n on n.oid = t.relnamespace
		where n.nspname = $1 and x.indisunique
		order by t.relname, i.relname`,
		[schema]
	);
	for (const { table, index, primary, columns } of uniques) {
		if (!tenantTables.has(table) || (primary && columns === 'id')) continue;
		if (columns.split(',')[0] !== 'tenant_id')
			problems.push(`${table}: unique rule ${index} (${columns}) does not start with tenant_id`);
	}

	const { rows: foreignKeys } = await db.query<{
		table: string;
		name: string;
		references: string;
		first: string;
		referencedFirst: string;
	}>(
		`select t.relname as table, c.conname as name, r.relname as references,
			(select attname from pg_attribute where attrelid = c.conrelid and attnum = c.conkey[1]) as first,
			(select attname from pg_attribute where attrelid = c.confrelid and attnum = c.confkey[1])
				as "referencedFirst"
		from pg_constraint c
			join pg_class t on t.oid = c.conrelid
			join pg_class r on r.oid = c.confrelid
			join pg_namespace n on n.oid = t.relnamespace
		where n.nspname = $1 and c.contype = 'f'
		order by t.relname, c.conname`,
		[schema]
	);
	for (const { table, name, references, first, referencedFirst } of foreignKeys) {
		if (!tenantTables.has(table) || !tenantTables.has(references)) continue;
		if (first !== 'tenant_id' || referencedFirst !== 'tenant_id')
			problems.push(`${table}: foreign key ${name} to ${references} does not start with tenant_id`);
	}

	// An exclusion constraint is a unique rule too, so it must not compare rows across stores.
	const { rows: exclusions } = await db.query<{
		table: string;
		name: string;
		first: string | null;
	}>(
		`select t.relname as table, c.conname as name,
			(select attname from pg_attribute where attrelid = c.conrelid and attnum = c.conkey[1]) as first
		from pg_constraint c
			join pg_class t on t.oid = c.conrelid
			join pg_namespace n on n.oid = t.relnamespace
		where n.nspname = $1 and c.contype = 'x'
		order by t.relname, c.conname`,
		[schema]
	);
	for (const { table, name, first } of exclusions) {
		if (tenantTables.has(table) && first !== 'tenant_id')
			problems.push(`${table}: exclusion constraint ${name} does not start with tenant_id`);
	}

	return problems;
}

let owner: pg.Client;
beforeAll(async () => {
	owner = await connectOwner();
});
afterAll(async () => {
	await owner.end();
});

describe('the catalogue check', () => {
	it('finds no problem in the real tables', async () => {
		expect(await tenantTableProblems(owner, 'public')).toEqual([]);
	});

	describe('on tables broken on purpose', () => {
		const schema = 'catalogue_check';

		// A T table with every safeguard; each broken table below lacks exactly one.
		const tenantTable = (name: string, extra = '') => `
			create table ${schema}.${name} (
				id uuid primary key default uuidv7(),
				tenant_id uuid not null,
				parent_id uuid,
				name text,
				unique (tenant_id, id)${extra}
			);
			alter table ${schema}.${name} enable row level security;
			alter table ${schema}.${name} force row level security;`;
		const policy = (table: string, name: keyof typeof expectedPolicies) =>
			name === 'tenant_isolation'
				? `create policy tenant_isolation on ${schema}.${table} to fm_app
					using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
					with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);`
				: `create policy platform_access on ${schema}.${table} to fm_platform
					using (true) with check (true);`;
		const bothPolicies = (table: string) =>
			policy(table, 'tenant_isolation') + policy(table, 'platform_access');

		beforeAll(async () => {
			await owner.query(`
				drop schema if exists ${schema} cascade;
				create schema ${schema};
				${tenantTable('complete', `, foreign key (tenant_id, parent_id) references ${schema}.complete (tenant_id, id)`)}
				${bothPolicies('complete')}

				${tenantTable('without_policies')}

				${tenantTable('without_force')}
				alter table ${schema}.without_force no force row level security;
				${bothPolicies('without_force')}

				${tenantTable('one_policy')}
				${policy('one_policy', 'tenant_isolation')}

				${tenantTable('unique_without_tenant', ', unique (name)')}
				${bothPolicies('unique_without_tenant')}

				create table ${schema}.without_tenant (id uuid primary key, branch_id uuid, note text);

				create table ${schema}.tenant_id_may_be_empty (id uuid primary key, tenant_id uuid);
				alter table ${schema}.tenant_id_may_be_empty enable row level security;
				alter table ${schema}.tenant_id_may_be_empty force row level security;
				${bothPolicies('tenant_id_may_be_empty')}

				${tenantTable('exclusion_without_tenant', ', period daterange, constraint no_overlap exclude using gist (period with &&)')}
				${bothPolicies('exclusion_without_tenant')}

				${tenantTable('foreign_key_without_tenant', `, foreign key (parent_id) references ${schema}.complete (id)`)}
				${bothPolicies('foreign_key_without_tenant')}
			`);
		});
		afterAll(async () => {
			await owner.query(`drop schema ${schema} cascade`);
		});

		it('names each table and what it lacks', async () => {
			expect(await tenantTableProblems(owner, schema)).toEqual([
				'tenant_id_may_be_empty: tenant_id may be empty',
				'without_tenant: has no tenant_id and is not a platform table',
				'without_force: row-level security is not forced',
				'one_policy: no policy platform_access',
				'without_policies: no policy tenant_isolation',
				'without_policies: no policy platform_access',
				'unique_without_tenant: unique rule unique_without_tenant_name_key (name) does not start with tenant_id',
				'foreign_key_without_tenant: foreign key foreign_key_without_tenant_parent_id_fkey to complete does not start with tenant_id',
				'exclusion_without_tenant: exclusion constraint no_overlap does not start with tenant_id'
			]);
		});
	});
});
