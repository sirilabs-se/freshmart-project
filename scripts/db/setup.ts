// Creates the database roles and the database. Safe to run again: it never drops anything.
// Needs only a PostgreSQL server and DATABASE_*_URL, so CI can use it without Docker.
import pg from 'pg';

type Env = Record<string, string | undefined>;
type Role = { name: string; password: string };

function required(env: Env, name: string): URL {
	const value = env[name];
	if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.`);
	return new URL(value);
}

function roleFrom(url: URL): Role {
	const name = decodeURIComponent(url.username);
	const password = decodeURIComponent(url.password);
	if (!name || !password) throw new Error(`${url.host}: the address needs a user and a password.`);
	return { name, password };
}

/** Connects as the superuser, waiting up to `seconds` for the server to accept connections. */
export async function connectAdmin(env: Env, seconds = 30): Promise<pg.Client> {
	const adminUrl = required(env, 'DATABASE_ADMIN_URL');
	for (let attempt = 1; ; attempt++) {
		const client = new pg.Client({ connectionString: adminUrl.href });
		try {
			await client.connect();
			return client;
		} catch (error) {
			await client.end().catch(() => {});
			// A wrong password will not fix itself, so stop at once (28P01: invalid_password).
			const wrongPassword = (error as { code?: string }).code === '28P01';
			if (wrongPassword || attempt >= seconds) throw error;
			await new Promise((resolve) => setTimeout(resolve, 1000));
		}
	}
}

export async function setupDatabase(env: Env, log: (line: string) => void = console.log) {
	const roleUrls = ['DATABASE_OWNER_URL', 'DATABASE_APP_URL', 'DATABASE_PLATFORM_URL'].map((name) =>
		required(env, name)
	);
	const roles = roleUrls.map(roleFrom);
	const owner = roles[0];

	const databases = new Set(roleUrls.map((url) => url.pathname.slice(1)));
	if (databases.size !== 1)
		throw new Error('The owner, app and platform addresses must name the same database.');
	const [database] = databases;

	const client = await connectAdmin(env);
	try {
		const id = (name: string) => client.escapeIdentifier(name);
		const literal = (value: string) => client.escapeLiteral(value);

		for (const role of roles) {
			const { rows } = await client.query<Record<string, boolean>>(
				`select rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
				from pg_roles where rolname = $1`,
				[role.name]
			);
			const found = rows[0];
			// Only wrong attributes are named, so a run repairs a role that was changed by hand, and
			// an admin that is not a superuser, such as Neon's, is not refused for naming the others.
			const repairs = found
				? Object.entries({
						rolsuper: 'nosuperuser',
						rolcreatedb: 'nocreatedb',
						rolcreaterole: 'nocreaterole',
						rolreplication: 'noreplication',
						rolbypassrls: 'nobypassrls'
					})
						.filter(([column]) => found[column])
						.map(([, attribute]) => ` ${attribute}`)
						.join('')
				: '';
			// A new role has none of them.
			await client.query(
				`${found ? 'alter' : 'create'} role ${id(role.name)} ` +
					`with login password ${literal(role.password)}${repairs}`
			);
			log(`Role ${role.name}: ${found ? 'updated' : 'created'}`);
		}

		const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [
			database
		]);
		if (rowCount) {
			log(`Database ${database}: already there`);
		} else {
			// An admin that is not a superuser must be able to act as the owner to give it a database.
			const may = await client.query<{ may: boolean }>(
				"select pg_has_role(current_user, $1, 'SET') as may",
				[owner.name]
			);
			if (!may.rows[0].may)
				await client.query(`grant ${id(owner.name)} to current_user with inherit false, set true`);
			await client.query(`create database ${id(database)} owner ${id(owner.name)}`);
			log(`Database ${database}: created`);
		}
	} finally {
		await client.end();
	}
}

if (import.meta.main) await setupDatabase(process.env);
