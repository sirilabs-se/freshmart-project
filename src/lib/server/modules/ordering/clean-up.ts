import { and, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { accountCartLifeMonths, guestCartLifeMs } from '#lib/domain/cart.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { carts } from '#lib/server/db/schema/index.ts';

/**
 * Deletes guest carts 30 days and accounts' carts 12 months after their last change
 * (docs/data-model.md, Keeping and deleting data). The job comes in 4.7.
 */
export async function cleanUp(tx: TenantTx, now: Date): Promise<void> {
	const guestsBefore = new Date(now.getTime() - guestCartLifeMs);
	const accountsBefore = new Date(now);
	accountsBefore.setUTCMonth(accountsBefore.getUTCMonth() - accountCartLifeMonths);
	await tx
		.delete(carts)
		.where(
			or(
				and(isNull(carts.accountId), lt(carts.updatedAt, guestsBefore)),
				and(isNotNull(carts.accountId), lt(carts.updatedAt, accountsBefore))
			)
		);
}
