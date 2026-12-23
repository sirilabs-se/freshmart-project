// Connections for integration tests. Tests act as fm_app or fm_platform;
// fm_owner is only for preparing data.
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
