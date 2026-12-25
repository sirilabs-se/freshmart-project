import { and, eq, gte, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import {
	expiredKeptMs,
	monthsBefore,
	unconfirmedLifeMs,
	unusedDeleteMonths,
	unusedWarnMonths,
	warningNoticeMs
} from '#lib/domain/retention.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { accounts, accountTokens, sessions } from '#lib/server/db/schema/index.ts';
import { addMessage } from '#lib/server/notifications/outbox.ts';

/** What the warning of an unused account needs to know about its store. */
export type StoreForWarnings = {
	/** Customers of a closed store cannot sign in, so they are neither warned nor deleted. */
	open: boolean;
	locale: 'sv' | 'en';
	/** The login page at the store's main address. */
	loginLink: string;
};

/** When an account was last used. */
const used = sql`coalesce(${accounts.lastActiveAt}, ${accounts.emailVerifiedAt})`;
const customer = eq(accounts.role, 'customer');

/**
 * Deletes accounts that were never confirmed or are no longer used, warning a customer first,
 * and sessions and links a day after they expired (docs/data-model.md, Keeping and deleting
 * data). Staff and owners are kept as long as they have the role.
 */
export async function cleanUp(tx: TenantTx, now: Date, store: StoreForWarnings): Promise<void> {
	const before = (ms: number) => new Date(now.getTime() - ms);

	// The accounts first: whatever writes to an account and its sessions locks the account first.
	// A visit at the same moment holds the row, and the conditions are checked again after it.
	await tx
		.delete(accounts)
		.where(
			and(
				customer,
				isNull(accounts.emailVerifiedAt),
				lt(accounts.createdAt, before(unconfirmedLifeMs))
			)
		);

	if (store.open) {
		await tx.delete(accounts).where(
			and(
				customer,
				isNotNull(accounts.emailVerifiedAt),
				sql`${used} < ${monthsBefore(now, unusedDeleteMonths).toISOString()}`,
				// Warned long enough ago, and not used since.
				lt(accounts.deletionWarnedAt, before(warningNoticeMs)),
				gte(accounts.deletionWarnedAt, used)
			)
		);
		const warned = await tx
			.update(accounts)
			.set({ deletionWarnedAt: now })
			.where(
				and(
					customer,
					isNotNull(accounts.emailVerifiedAt),
					sql`${used} < ${monthsBefore(now, unusedWarnMonths).toISOString()}`,
					// Not warned yet in this unused period.
					or(isNull(accounts.deletionWarnedAt), lt(accounts.deletionWarnedAt, used))
				)
			)
			.returning({ email: accounts.email });
		for (const { email } of warned) {
			await addMessage(tx, {
				template: 'unused-account',
				recipient: email,
				payload: { link: store.loginLink },
				locale: store.locale
			});
		}
	} else {
		// Their time starts with a new warning when the store opens.
		await tx
			.update(accounts)
			.set({ deletionWarnedAt: null })
			.where(isNotNull(accounts.deletionWarnedAt));
	}

	await tx.delete(sessions).where(lt(sessions.expiresAt, before(expiredKeptMs)));
	await tx.delete(accountTokens).where(lt(accountTokens.expiresAt, before(expiredKeptMs)));
}
