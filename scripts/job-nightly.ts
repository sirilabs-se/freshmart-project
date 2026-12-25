// `npm run job:nightly [-- --now=2029-01-01]`: runs the nightly job once on the local database.
// The app's code is loaded through Vite, as the development server loads it.
import { parseArgs } from 'node:util';
import { createServer } from 'vite';
import { nonLocalProblem } from './db/local.ts';

const problem = nonLocalProblem(process.env);
if (problem) {
	console.error(`Refusing to run: ${problem}`);
	process.exit(1);
}
const { values } = parseArgs({ options: { now: { type: 'string' } } });
const now = values.now ? new Date(values.now) : new Date();
if (Number.isNaN(now.getTime())) {
	console.error('--now takes a date, such as 2029-01-01');
	process.exit(1);
}

const server = await createServer({
	appType: 'custom',
	// A cache of its own, so that a running development server keeps its cache.
	cacheDir: 'node_modules/.vite-job',
	logLevel: 'warn',
	server: { middlewareMode: true, hmr: false, watch: null }
});
let failed = false;
try {
	const job = (await server.ssrLoadModule('/src/lib/server/jobs/run-once.ts')) as {
		runOnce: (now: Date) => Promise<void>;
	};
	await job.runOnce(now);
} catch (error) {
	failed = true;
	const { code } = error as { code?: unknown };
	console.error(`The job failed: ${typeof code === 'string' ? code : 'error'}`);
}
await server.close();
// The database pool would keep the process alive.
process.exit(failed ? 1 : 0);
