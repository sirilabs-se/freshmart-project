// Runs before the integration tests, so a stopped database gives one clear line, not a stack trace.
import { connectAdmin } from '../../scripts/db/setup.ts';
import { testEnv } from './env.ts';

try {
	const admin = await connectAdmin(testEnv, 2);
	await admin.end();
} catch (error) {
	const code = (error as { code?: string }).code;
	const notRunning = code === 'ECONNREFUSED' || code === 'ENOTFOUND';
	console.error(
		notRunning
			? 'The database is not running. Start it with: npm run db:setup'
			: `Cannot connect to the database: ${error instanceof Error ? error.message : String(error)}`
	);
	process.exit(1);
}
