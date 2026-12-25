// npm run online:setup on the local server, as an admin that is not a superuser, like Neon's.
// The owner role and the database are the test's own. The app and platform roles have their names
// fixed in the migrations, so they are the local ones, and keep their passwords.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testEnv } from '../../tests/db/env.ts';
import { connectAdmin } from '../db/setup.ts';
import { refuseStrongRoles, setUpOnline } from './setup.ts';

const database = 'freshmart_online_test';
const adminRole = 'fm_online_admin';
const ownerRole = 'fm_online_owner';
const password = 'fm_online_local';

/** The local address with another user and database. */
function address(base: string, user?: string, secret?: string, name = database) {
	const url = new URL(base);
	if (user) url.username = user;
	if (secret) url.password = secret;
	url.pathname = `/${name}`;
	return url.href;
}

const env = {
	DATABASE_ADMIN_URL: address(testEnv.DATABASE_ADMIN_URL!, adminRole, password, 'postgres'),
	DATABASE_OWNER_URL: address(testEnv.DATABASE_OWNER_URL!, ownerRole, password),
	DATABASE_APP_URL: address(testEnv.DATABASE_APP_URL!),
	DATABASE_PLATFORM_URL: address(testEnv.DATABASE_PLATFORM_URL!)
};

const folder = mkdtempSync(join(tmpdir(), 'fm-online-'));
const path = join(folder, '.env.online');
let superuser: pg.Client;

async function remove() {
	await superuser.query(`drop database if exists ${database} with (force)`);
	await superuser.query(`drop role if exists ${ownerRole}`);
	const { rowCount } = await superuser.query('select 1 from pg_roles where rolname = $1', [
		adminRole
	]);
	if (!rowCount) return;
	await superuser.query(`revoke fm_app, fm_platform from ${adminRole}`);
	await superuser.query(`drop role ${adminRole}`);
}

beforeAll(async () => {
	writeFileSync(
		path,
		Object.entries(env)
			.map(([name, value]) => `${name}=${value}\n`)
			.join('')
	);
	superuser = await connectAdmin(testEnv, 2);
	await remove();
	await superuser.query(
		`create role ${adminRole} with login password '${password}' createdb createrole bypassrls`
	);
	// What it would have had from creating them itself.
	await superuser.query(
		`grant fm_app, fm_platform to ${adminRole} with admin option, inherit false, set false`
	);
});

afterAll(async () => {
	await remove();
	await superuser.end();
	rmSync(folder, { recursive: true });
});

const run = async () => {
	const lines: string[] = [];
	await setUpOnline({
		path,
		hostProblem: () => undefined,
		sslMode: null,
		database,
		log: (line) => lines.push(line)
	});
	return lines.join('\n');
};

const attributes = async () =>
	(
		await superuser.query<{ rolname: string; rolsuper: boolean; rolcreatedb: boolean }>(
			`select rolname, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls from pg_roles
			where rolname = any($1) order by rolname`,
			[[ownerRole, 'fm_app', 'fm_platform']]
		)
	).rows;

describe('online:setup', () => {
	it('works twice, repairs a changed role and prints no address or password', async () => {
		const first = await run();
		expect(first).toContain(`Role ${ownerRole}: created`);
		await superuser.query(`alter role ${ownerRole} createdb`);
		const second = await run();
		expect(second).toContain(`Database ${database}: already there`);
		expect((await attributes()).every((role) => !role.rolcreatedb && !role.rolsuper)).toBe(true);
		for (const output of [first, second]) {
			expect(output).not.toContain('postgres://');
			expect(output).not.toContain(password);
		}
	});

	it('shows fm_app no store data without a store, and only its own with one', async () => {
		const app = new pg.Client({ connectionString: env.DATABASE_APP_URL });
		await app.connect();
		try {
			const settings = async () =>
				(await app.query<{ tenant_id: string }>('select tenant_id from tenant_settings')).rows;
			expect(await settings()).toEqual([]);
			const { rows } = await app.query<{ id: string }>(
				"select id from tenants where slug = 'freshmart'"
			);
			await app.query("select set_config('app.tenant_id', $1, false)", [rows[0].id]);
			expect(await settings()).toEqual([{ tenant_id: rows[0].id }]);
		} finally {
			await app.end();
		}
	});

	it('stops on a role that can pass by row-level security', async () => {
		await expect(refuseStrongRoles(env, [adminRole, 'fm_app'])).rejects.toThrow(
			`row-level security: ${adminRole}.`
		);
	});

	it('refuses an address outside Neon before it writes or connects', async () => {
		await expect(setUpOnline({ path })).rejects.toThrow('DATABASE_ADMIN_URL is not on a host');
	});
});
