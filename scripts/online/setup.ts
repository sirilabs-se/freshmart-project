// npm run online:setup: the roles, the database and the sample stores on Neon. Safe to run again.
// No address or password is printed.
import pg from 'pg';
import { migrateDatabase } from '../db/migrate.ts';
import { databaseReason } from '../db/reason.ts';
import { addSampleStores } from '../db/sample.ts';
import { connectAdmin, setupDatabase } from '../db/setup.ts';
import {
	envFile,
	neonProblem,
	readEnvFile,
	redact,
	roleSettings,
	withRoleAddresses,
	type Env
} from './settings.ts';

type Options = {
	path: string;
	/** The tests run against the local server, which has no TLS and is not Neon. */
	hostProblem?: typeof neonProblem;
	sslMode?: 'verify-full' | null;
	database?: string;
	log?: (line: string) => void;
};

export async function setUpOnline({
	path,
	hostProblem = neonProblem,
	sslMode = 'verify-full',
	database = 'freshmart',
	log = console.log
}: Options) {
	const secure = (value: string) => {
		if (!sslMode) return value;
		const url = new URL(value);
		url.search = `?sslmode=${sslMode}`;
		return url.href;
	};
	const check = (env: Env, name: string) => {
		const problem = hostProblem(name, env[name]);
		if (problem) throw new Error(problem);
	};

	const read = readEnvFile(path);
	// Every address is checked before anything is written or connected to.
	check(read, 'DATABASE_ADMIN_URL');
	const names = Object.keys(roleSettings);
	for (const name of names) if (read[name]) check(read, name);

	const env = withRoleAddresses(path, read, database);
	for (const name of ['DATABASE_ADMIN_URL', ...names]) env[name] = secure(env[name]!);

	await setupDatabase(env, log);
	await refuseStrongRoles(
		env,
		names.map((name) => decodeURIComponent(new URL(env[name]!).username))
	);
	await migrateDatabase(env.DATABASE_OWNER_URL!);
	log('Migrations applied');
	await addSampleStores(env.DATABASE_PLATFORM_URL!);
	log('Sample stores ready');
}

/** A role that can pass by row-level security would let one store read another's data. */
export async function refuseStrongRoles(env: Env, roles: string[]) {
	const client: pg.Client = await connectAdmin(env);
	try {
		const { rows } = await client.query<{ name: string }>(
			`select rolname as name from pg_roles r where rolname = any($1) and (
				rolsuper or rolbypassrls or exists (
					select 1 from pg_roles n where n.rolname = 'neon_superuser'
						and pg_has_role(r.oid, n.oid, 'member')))
			order by 1`,
			[roles]
		);
		if (rows.length)
			throw new Error(
				`These roles can pass by row-level security: ${rows.map((row) => row.name).join(', ')}. ` +
					"Delete them in Neon's console, then run the setup again."
			);
	} finally {
		await client.end();
	}
}

if (import.meta.main) {
	try {
		await setUpOnline({ path: envFile });
		console.log('Done. Start with: npm run online');
	} catch (error) {
		console.error(`Online setup failed: ${redact(databaseReason(error))}`);
		process.exitCode = 1;
	}
}
