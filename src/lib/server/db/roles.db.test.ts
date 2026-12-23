// The role limits from task 0.2, checked as each role itself.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { connectApp, connectPlatform } from '../../../../tests/db/connections.ts';

const roles = [
	['fm_app', connectApp],
	['fm_platform', connectPlatform]
] as const;

describe.each(roles)('%s', (roleName, connect) => {
	let client: pg.Client;

	beforeAll(async () => {
		client = await connect();
	});
	afterAll(async () => {
		await client.end();
	});

	it('is connected to the test database as itself', async () => {
		const { rows } = await client.query('select current_user, current_database()');
		expect(rows[0]).toEqual({ current_user: roleName, current_database: 'freshmart_test' });
	});

	it('is not a superuser, cannot bypass row-level security, and cannot create roles or databases', async () => {
		const { rows } = await client.query(
			'select rolsuper, rolbypassrls, rolcreaterole, rolcreatedb from pg_roles where rolname = current_user'
		);
		expect(rows[0]).toEqual({
			rolsuper: false,
			rolbypassrls: false,
			rolcreaterole: false,
			rolcreatedb: false
		});
	});

	it('cannot create a table in public', async () => {
		await expect(client.query('create table public.not_allowed (id int)')).rejects.toThrow(
			'permission denied for schema public'
		);
	});

	it("cannot read Drizzle's migration table", async () => {
		await expect(client.query('select * from drizzle.__drizzle_migrations')).rejects.toThrow(
			'permission denied for schema drizzle'
		);
	});
});
