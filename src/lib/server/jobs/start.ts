// Starts the nightly job of the app process. Called from init in hooks.server.ts.
import { jobTables, readPlatform, withTenant } from '#lib/server/db/index.ts';
import { cleanUp as platformCleanUp } from '#lib/server/modules/platform/index.ts';
import { listStores } from '#lib/server/modules/tenancy/index.ts';
import { errorCode } from '#lib/server/error-log.ts';
import { storage } from '#lib/server/storage/index.ts';
import { createNightly } from './nightly.ts';

const started = Symbol.for('freshmart.nightly');
/** The first look comes a little after the start, when the app is serving. */
const firstLookMs = 10_000;
const lookEveryMs = 60_000;

export function startNightlyJob(env: { platformDomain: string; dev: boolean }) {
	// The development server may run init again: keep one job.
	const global = globalThis as { [started]?: boolean };
	if (global[started]) return;
	global[started] = true;

	const job = createNightly({
		withTenant,
		stores: () => readPlatform(listStores),
		tables: jobTables(),
		platformCleanUp,
		storage,
		...env
	});
	let stopped = false;
	let timer: ReturnType<typeof setTimeout>;
	let running: Promise<void> = Promise.resolve();

	function look() {
		running = job
			.runIfDue()
			// Also when the database is away: try again at the next look.
			.catch((error) => console.error(`Nightly job: ${errorCode(error)}`))
			.then(() => {
				if (!stopped) timer = setTimeout(look, lookEveryMs);
			});
	}
	timer = setTimeout(look, firstLookMs);

	// Sent by adapter-node when the server has stopped taking requests.
	process.once('sveltekit:shutdown' as 'SIGTERM', () => {
		stopped = true;
		clearTimeout(timer);
		job.stop();
		void running;
	});
}
