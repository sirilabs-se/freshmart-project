// Every limit on how often something may be tried, and the counting of it (rate_limits). A
// count is a transaction of its own, so it stays whatever happens to the request afterwards,
// except for limits on what succeeds (`count`).
import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { TenantTx, WithTenant } from '#lib/server/db/tenant.ts';
import { rateLimits } from '#lib/server/db/schema/index.ts';

const minute = 60_000;

export const limits = {
	/** Wrong passwords and links for one account from one IP. */
	passwordByAccount: { max: 10, windowMs: 15 * minute },
	passwordByIp: { max: 100, windowMs: 15 * minute },
	/** Emails that a visitor can make the store send. */
	emailByAddress: { max: 3, windowMs: 60 * minute },
	emailByIp: { max: 10, windowMs: 60 * minute },
	/** Invites of staff, to one address and from one store. */
	inviteByAddress: { max: 3, windowMs: 60 * minute },
	inviteByStore: { max: 20, windowMs: 60 * minute },
	/** Carts that guests start. */
	newCartByIp: { max: 100, windowMs: 60 * minute },
	/** Promo codes that were refused. */
	refusedCodeByIp: { max: 20, windowMs: 15 * minute },
	/** Orders that were placed. */
	orderByPhone: { max: 5, windowMs: 60 * minute },
	orderByIp: { max: 20, windowMs: 60 * minute },
	/** Texts, which cost money: to one number, and from one store. */
	textByPhone: { max: 5, windowMs: 24 * 60 * minute },
	textByStore: { max: 200, windowMs: 24 * 60 * minute }
} as const;

export type LimitName = keyof typeof limits;

/** One thing to count: the limit, and who or what it is counted for. */
export type Hit = { limit: LimitName; who: string[] };

/** Only a hash is stored, so the table holds no email or IP. */
const keyOf = (storeId: string, { limit, who }: Hit) =>
	createHash('sha256')
		.update(JSON.stringify([storeId, limit, ...who]))
		.digest('hex');

/** Thrown to roll the counting back. */
export class OverLimit extends Error {
	// Written out: `npm run platform:admin` loads this file with plain Node, which only strips types.
	readonly retryAt: Date;
	constructor(retryAt: Date) {
		super('Over a limit');
		this.retryAt = retryAt;
	}
}

/**
 * Counts one try against every limit, or none of them. Returns null if it may go ahead, else when
 * it may be tried again. Counting happens before the work, so requests at the same moment cannot
 * all slip under a limit; `refund` takes back the count of a try that turned out right.
 *
 * Callers name the limit for one account or address before the limit for an IP, so that two
 * requests cannot wait for each other.
 */
export function take(
	withTenant: WithTenant,
	storeId: string,
	hits: Hit[],
	now: Date
): Promise<Date | null> {
	return takeIn((work) => withTenant(storeId, work), storeId, hits, now);
}

/** What counting needs of a transaction, a store's or the platform's. */
type Counting = Pick<TenantTx, 'insert' | 'update'>;
type InTransaction = <T>(work: (tx: Counting) => Promise<T>) => Promise<T>;

/** `take` in another kind of transaction. `scope` keeps its counts apart: a store's id, or 'platform'. */
export async function takeIn(
	run: InTransaction,
	scope: string,
	hits: Hit[],
	now: Date
): Promise<Date | null> {
	try {
		await run((tx) => count(tx, scope, hits, now));
		return null;
	} catch (error) {
		if (error instanceof OverLimit) return error.retryAt;
		throw error;
	}
}

/**
 * Counts in the caller's own transaction, for limits on what succeeds: nothing is counted if that
 * transaction is rolled back. Throws `OverLimit`, which must roll it back.
 */
export async function count(tx: Counting, storeId: string, hits: Hit[], now: Date): Promise<void> {
	for (const hit of hits) {
		const { max, windowMs } = limits[hit.limit];
		const at = now.toISOString();
		const over = new Date(now.getTime() - windowMs).toISOString();
		const ended = sql`${rateLimits.windowStart} <= ${over}::timestamptz`;
		const [row] = await tx
			.insert(rateLimits)
			.values({ keyHash: keyOf(storeId, hit), windowStart: now, count: 1 })
			.onConflictDoUpdate({
				target: rateLimits.keyHash,
				set: {
					count: sql`case when ${ended} then 1 else ${rateLimits.count} + 1 end`,
					windowStart: sql`case when ${ended} then ${at}::timestamptz else ${rateLimits.windowStart} end`
				}
			})
			.returning();
		if (row.count > max) throw new OverLimit(new Date(row.windowStart.getTime() + windowMs));
	}
}

/**
 * For what is left out when over a limit, while the caller's transaction goes on: counts against
 * every limit or none of them, and names the one that is full.
 */
export async function countIfUnder(
	tx: TenantTx,
	storeId: string,
	hits: Hit[],
	now: Date
): Promise<LimitName | null> {
	let full: LimitName | null = null;
	try {
		// A savepoint, which a full limit rolls back to.
		await tx.transaction(async (savepoint) => {
			for (const hit of hits) {
				full = hit.limit;
				await count(savepoint, storeId, [hit], now);
			}
			full = null;
		});
	} catch (error) {
		if (!(error instanceof OverLimit)) throw error;
	}
	return full;
}

/** Forgets every try counted against this limit. */
export async function clear(withTenant: WithTenant, storeId: string, hit: Hit): Promise<void> {
	await withTenant(storeId, (tx) =>
		tx.delete(rateLimits).where(eq(rateLimits.keyHash, keyOf(storeId, hit)))
	);
}

/** Takes back one try from each of these limits. */
export function refund(withTenant: WithTenant, storeId: string, hits: Hit[]): Promise<void> {
	return refundIn((work) => withTenant(storeId, work), storeId, hits);
}

export async function refundIn(run: InTransaction, scope: string, hits: Hit[]): Promise<void> {
	await run(async (tx) => {
		for (const hit of hits) {
			await tx
				.update(rateLimits)
				.set({ count: sql`greatest(${rateLimits.count} - 1, 0)` })
				.where(eq(rateLimits.keyHash, keyOf(scope, hit)));
		}
	});
}
