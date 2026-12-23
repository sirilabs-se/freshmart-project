// Creates the database roles and the database. Safe to run again: it never drops anything.
// Needs only a PostgreSQL server and DATABASE_*_URL, so CI can use it without Docker.
import pg from 'pg';

type Role = { name: string; password: string };

function required(name: string): URL {
	const value = process.env[name];
	if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.`);
	return new URL(value);
}

function roleFrom(url: URL): Role {
	const name = decodeURIComponent(url.username);
	const password = decodeURIComponent(url.password);
	if (!name || !password) throw new Error(`${url.host}: the address needs a user and a password.`);
	return { name, password };
}

const adminUrl = required('DATABASE_ADMIN_URL');
const roleUrls = ['DATABASE_OWNER_URL', 'DATABASE_APP_URL', 'DATABASE_PLATFORM_URL'].map(required);
const [owner, ...others] = roleUrls.map(roleFrom);

const databases = new Set(roleUrls.map((url) => url.pathname.slice(1)));
if (databases.size !== 1)
	throw new Error('The owner, app and platform addresses must name the same database.');
const [database] = databases;

async function connect(): Promise<pg.Client> {
	// Wait up to 30 seconds for the server to accept connections.
	for (let attempt = 1; ; attempt++) {
		const client = new pg.Client({ connectionString: adminUrl.href });
		try {
			await client.connect();
			return client;
		} catch (error) {
			await client.end().catch(() => {});
			// A wrong password will not fix itself, so stop at once (28P01: invalid_password).
			const wrongPassword = (error as { code?: string }).code === '28P01';
			if (wrongPassword || attempt === 30) throw error;
			await new Promise((resolve) => setTimeout(resolve, 1000));
		}
	}
}

const client = await connect();
try {
	const id = (name: string) => client.escapeIdentifier(name);
	const literal = (value: string) => client.escapeLiteral(value);

	for (const role of [owner, ...others]) {
		const { rowCount } = await client.query('select 1 from pg_roles where rolname = $1', [
			role.name
		]);
		const verb = rowCount ? 'alter' : 'create';
		// The attributes are set every time, so a run also repairs a role that was changed by hand.
		await client.query(
			`${verb} role ${id(role.name)} with login password ${literal(role.password)} ` +
				'nosuperuser nocreatedb nocreaterole noreplication nobypassrls'
		);
		console.log(`Role ${role.name}: ${rowCount ? 'updated' : 'created'}`);
	}

	const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [
		database
	]);
	if (rowCount) {
		console.log(`Database ${database}: already there`);
	} else {
		await client.query(`create database ${id(database)} owner ${id(owner.name)}`);
		console.log(`Database ${database}: created`);
	}
} finally {
	await client.end();
}
