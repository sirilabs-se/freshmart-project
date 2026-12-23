// Runs the migrations as fm_owner. Unlike `drizzle-kit migrate`, it prints why a migration failed.
// Uses Drizzle's default migration table, drizzle.__drizzle_migrations, as drizzle-kit does.
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

const url = process.env.DATABASE_OWNER_URL;
if (!url) throw new Error('DATABASE_OWNER_URL is not set. Copy .env.example to .env.');

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
	await migrate(drizzle(client), { migrationsFolder: 'src/lib/server/db/migrations' });
	console.log('Migrations applied');
} catch (error) {
	// The reason is usually on the cause, such as "function nope() does not exist".
	const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
	console.error('Migration failed:', cause instanceof Error ? cause.message : cause);
	process.exitCode = 1;
} finally {
	await client.end();
}
