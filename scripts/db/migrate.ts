// Runs the migrations as fm_owner. Unlike `drizzle-kit migrate`, it prints why a migration failed.
// Uses Drizzle's default migration table, drizzle.__drizzle_migrations, as drizzle-kit does.
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';

// fileURLToPath, not .pathname, so a space in the folder path is not turned into %20.
const migrationsFolder = fileURLToPath(
	new URL('../../src/lib/server/db/migrations', import.meta.url)
);

/** Applies the migrations that have not run yet. Throws with the database's reason on failure. */
export async function migrateDatabase(ownerUrl: string) {
	const client = new pg.Client({ connectionString: ownerUrl });
	await client.connect();
	try {
		await migrate(drizzle(client), { migrationsFolder });
	} catch (error) {
		// The reason is usually on the cause, such as "function nope() does not exist".
		const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
		throw new Error(`Migration failed: ${cause instanceof Error ? cause.message : String(cause)}`, {
			cause: error
		});
	} finally {
		await client.end();
	}
}

if (import.meta.main) {
	const url = process.env.DATABASE_OWNER_URL;
	if (!url) throw new Error('DATABASE_OWNER_URL is not set. Copy .env.example to .env.');
	try {
		await migrateDatabase(url);
		console.log('Migrations applied');
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	}
}
