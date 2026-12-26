// A small pool as fm_platform, which sees every store: for the notification worker and with-platform.ts
// (.dependency-cruiser.js).
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';

export type PlatformDb = NodePgDatabase;

export function createPlatformDb(url: string): { db: PlatformDb; end: () => Promise<void> } {
	const pool = new pg.Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 5000 });
	// An idle connection that breaks must not stop the app. Logs hold a code only.
	pool.on('error', (error: Error & { code?: string }) =>
		console.error(`Platform database pool: ${error.code ?? 'error'}`)
	);
	return { db: drizzle(pool), end: () => pool.end() };
}
