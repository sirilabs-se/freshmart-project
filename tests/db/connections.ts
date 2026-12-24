// Connections for integration tests. Tests act as fm_app or fm_platform, and prepare data as
// fm_platform: with forced row-level security, fm_owner cannot write store data.
import pg from 'pg';
import { testEnv } from './env.ts';

async function connect(name: string): Promise<pg.Client> {
	const client = new pg.Client({ connectionString: testEnv[name] });
	await client.connect();
	return client;
}

export const connectApp = () => connect('DATABASE_APP_URL');
export const connectPlatform = () => connect('DATABASE_PLATFORM_URL');
export const connectOwner = () => connect('DATABASE_OWNER_URL');

/** A pool as fm_app, as the app uses for withTenant(). End it after the tests. */
export const appPool = (max = 10) =>
	new pg.Pool({ connectionString: testEnv.DATABASE_APP_URL, max });

/** A pool as fm_platform, for preparing data. End it after the tests. */
export const platformPool = () => new pg.Pool({ connectionString: testEnv.DATABASE_PLATFORM_URL });

/** The database's own message for a failed query; Drizzle puts it on the cause. */
export async function failure(query: PromiseLike<unknown>): Promise<string> {
	try {
		await query;
	} catch (error) {
		const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
		return cause instanceof Error ? cause.message : String(cause);
	}
	throw new Error('Expected the query to fail, but it succeeded.');
}
