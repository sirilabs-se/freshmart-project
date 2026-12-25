// The two platform tables that the nightly job writes without a store: job_runs, and the old
// counts in rate_limits. Neither holds store data, so no withTenant() is needed.
import { lt, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { jobRuns, rateLimits } from './schema/index.ts';

/** A run that has not finished after this long was cut off. */
const cutOffMs = 60 * 60_000;

export function createJobTables(pool: pg.Pool) {
	const db = drizzle(pool);
	return {
		/**
		 * Takes the run that fell due at `due`, or returns false if it has been made or is being
		 * made. One statement, so that two processes at the same moment give one run.
		 */
		async claim(name: string, now: Date, due: Date): Promise<boolean> {
			const finished = sql`${jobRuns.lastFinishedAt} >= ${jobRuns.lastStartedAt}`;
			const cutOff = new Date(now.getTime() - cutOffMs);
			const taken = await db
				.insert(jobRuns)
				.values({ name, lastStartedAt: now })
				.onConflictDoUpdate({
					target: jobRuns.name,
					set: { lastStartedAt: now },
					setWhere: sql`(${finished} and ${jobRuns.lastStartedAt} < ${due.toISOString()})
						or (${finished} is not true and ${jobRuns.lastStartedAt} < ${cutOff.toISOString()})`
				})
				.returning({ name: jobRuns.name });
			return taken.length > 0;
		},
		async finish(name: string, now: Date): Promise<void> {
			await db
				.update(jobRuns)
				.set({ lastFinishedAt: now })
				.where(sql`${jobRuns.name} = ${name}`);
		},
		async deleteRateLimits(before: Date): Promise<void> {
			await db.delete(rateLimits).where(lt(rateLimits.windowStart, before));
		}
	};
}

export type JobTables = ReturnType<typeof createJobTables>;
