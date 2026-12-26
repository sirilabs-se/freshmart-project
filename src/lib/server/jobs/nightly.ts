// The nightly job: deletes what is no longer needed, warns customers before an unused account is
// deleted, and counts what is popular (docs/architecture.md, The nightly job). It works as fm_app,
// one store at a time.
import { rateLimitKeptMs } from '#lib/domain/retention.ts';
import type { JobTables } from '#lib/server/db/job-runs.ts';
import type { WithTenant } from '#lib/server/db/tenant.ts';
import { errorCode } from '#lib/server/error-log.ts';
import { cleanUp as cleanUpAccounts } from '#lib/server/modules/accounts/index.ts';
import {
	cleanUp as cleanUpCatalogue,
	savePopularity,
	usedPictureKeys
} from '#lib/server/modules/catalogue/index.ts';
import { cleanUp as cleanUpOrdering, unitsOrdered } from '#lib/server/modules/ordering/index.ts';
import { jobStore, mainHostname, usedBrandKeys } from '#lib/server/modules/tenancy/index.ts';
import { cleanUp as cleanUpMessages } from '#lib/server/notifications/index.ts';
import { deleteUnusedPictures } from '#lib/server/storage/clean-up.ts';
import type { Storage } from '#lib/server/storage/local.ts';
import { lastDue } from './due.ts';

export const jobName = 'nightly';

export type NightlyNeeds = {
	withTenant: WithTenant;
	/** Every store, closed ones too. */
	stores: () => Promise<{ id: string }[]>;
	tables: JobTables;
	/** Deletes what platform admin no longer needs. */
	platformCleanUp: (now: Date) => Promise<void>;
	storage: Storage;
	platformDomain: string;
	/** The development server is reached over plain HTTP, on its own port. */
	dev: boolean;
	now?: () => Date;
	/** Gets counts, store ids and error codes, never personal data. */
	log?: (line: string) => void;
};

export function createNightly({
	withTenant,
	stores,
	tables,
	platformCleanUp,
	storage,
	platformDomain,
	dev,
	now = () => new Date(),
	log = console.log
}: NightlyNeeds) {
	let stopped = false;

	async function cleanStore(storeId: string, at: Date) {
		const branchIds = await withTenant(storeId, async (tx) => {
			const store = await jobStore(tx);
			const host = mainHostname(store.primaryHostname, store.slug, platformDomain);
			// Accounts first: they lock the account before what belongs to it.
			await cleanUpAccounts(tx, at, {
				open: store.open,
				locale: store.locale,
				loginLink: dev ? `http://${host}:5173/login` : `https://${host}/login`
			});
			await cleanUpOrdering(tx, at);
			await cleanUpCatalogue(tx, at);
			await cleanUpMessages(tx, at);
			return store.branchIds;
		});
		for (const branchId of branchIds) {
			await withTenant(storeId, async (tx) =>
				savePopularity(tx, branchId, await unitsOrdered(tx, branchId, at))
			);
		}
		// Last: storage that fails must not leave the rest of the store's night undone.
		const used = () =>
			withTenant(
				storeId,
				async (tx) => new Set([...(await usedPictureKeys(tx)), ...(await usedBrandKeys(tx))])
			);
		await deleteUnusedPictures(storage, storeId, used, at);
	}

	/** Goes through every store, closed ones too. False if it was stopped before the last one. */
	async function run(at: Date): Promise<boolean> {
		await tables.deleteRateLimits(new Date(at.getTime() - rateLimitKeptMs));
		// The stores are still cleaned if this fails: tried again the next night.
		await platformCleanUp(at).catch((error) => log(`Nightly job, platform: ${errorCode(error)}`));
		let done = 0;
		let failed = 0;
		for (const { id } of await stores()) {
			if (stopped) return false;
			try {
				await cleanStore(id, at);
				done++;
			} catch (error) {
				// Tried again the next night.
				failed++;
				log(`Nightly job, store ${id}: ${errorCode(error)}`);
			}
		}
		log(`Nightly job: ${done} stores done, ${failed} failed`);
		return true;
	}

	return {
		run,
		/** Runs if tonight's run is due and no process has taken it. */
		async runIfDue() {
			const at = now();
			if (stopped || !(await tables.claim(jobName, at, lastDue(at)))) return;
			// A run that was stopped stays unfinished, and is taken up again.
			if (await run(at)) await tables.finish(jobName, now());
		},
		stop() {
			stopped = true;
		}
	};
}
