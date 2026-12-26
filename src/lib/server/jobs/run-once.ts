// One run of the nightly job, for `npm run job:nightly` on a local database. It runs whether or
// not tonight's run is due, and leaves job_runs alone.
import { PLATFORM_DOMAIN } from '$app/env/private';
import { jobTables, readPlatform, withTenant } from '#lib/server/db/index.ts';
import { cleanUp as platformCleanUp } from '#lib/server/modules/platform/index.ts';
import { listStores } from '#lib/server/modules/tenancy/index.ts';
import { storage } from '#lib/server/storage/index.ts';
import { createNightly } from './nightly.ts';

export async function runOnce(now: Date) {
	const job = createNightly({
		withTenant,
		stores: () => readPlatform(listStores),
		tables: jobTables(),
		platformCleanUp,
		storage,
		platformDomain: PLATFORM_DOMAIN,
		dev: true
	});
	await job.run(now);
}
