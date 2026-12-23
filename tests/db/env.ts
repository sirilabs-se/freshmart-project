// Addresses for the integration tests: the same server and roles as .env,
// but always the database `freshmart_test`, so `freshmart` is never touched.
import { existsSync } from 'node:fs';
import { databaseUrlNames } from '../../scripts/db/local.ts';

export const testDatabase = 'freshmart_test';

if (existsSync('.env')) process.loadEnvFile('.env');

function toTestDatabase(value: string | undefined): string | undefined {
	if (!value) return value;
	const url = new URL(value);
	url.pathname = `/${testDatabase}`;
	return url.href;
}

/** DATABASE_*_URL with every database but the superuser's replaced by `freshmart_test`. */
export const testEnv: Record<string, string | undefined> = Object.fromEntries(
	databaseUrlNames.map((name) => [
		name,
		name === 'DATABASE_ADMIN_URL' ? process.env[name] : toTestDatabase(process.env[name])
	])
);
