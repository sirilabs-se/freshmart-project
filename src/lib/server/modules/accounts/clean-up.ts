import { and, isNull, lt } from 'drizzle-orm';
import type { TenantTx } from '#lib/server/db/index.ts';
import { accounts, accountTokens, sessions } from '#lib/server/db/schema/index.ts';

const day = 24 * 60 * 60_000;

/**
 * Deletes sessions and links a day after they expired, and accounts that were never confirmed
 * after 30 days (docs/data-model.md, Keeping and deleting data). The job comes in 4.7.
 */
export async function cleanUp(tx: TenantTx, now: Date): Promise<void> {
	const dayAgo = new Date(now.getTime() - day);
	await tx.delete(sessions).where(lt(sessions.expiresAt, dayAgo));
	await tx.delete(accountTokens).where(lt(accountTokens.expiresAt, dayAgo));
	await tx
		.delete(accounts)
		.where(
			and(
				isNull(accounts.emailVerifiedAt),
				lt(accounts.createdAt, new Date(now.getTime() - 30 * day))
			)
		);
}
