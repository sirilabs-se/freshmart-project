// Reads of the store's promo codes.
import { and, desc, eq, gt, isNull, lte, or } from 'drizzle-orm';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { carts, promoCodes } from '#lib/server/db/schema/index.ts';

export type PromoCode = typeof promoCodes.$inferSelect;

/** The code written so, in upper case, or null. */
export async function findCode(tx: TenantTx, code: string): Promise<PromoCode | null> {
	const [found] = await tx.select().from(promoCodes).where(eq(promoCodes.code, code));
	return found ?? null;
}

/** The code of a cart, or null. */
export async function codeOfCart(tx: TenantTx, cartId: string): Promise<PromoCode | null> {
	const [found] = await tx
		.select({ promo: promoCodes })
		.from(carts)
		.innerJoin(promoCodes, eq(promoCodes.id, carts.promoCodeId))
		.where(eq(carts.id, cartId));
	return found?.promo ?? null;
}

/**
 * The first-order code to tell visitors about: one that works now, the highest percentage first,
 * then the first in the alphabet. Null: there is none.
 */
export async function firstOrderOffer(
	tx: TenantTx,
	now: Date
): Promise<{ code: string; percent: number } | null> {
	const found = await tx
		.select({ code: promoCodes.code, percent: promoCodes.percent })
		.from(promoCodes)
		.where(
			and(
				eq(promoCodes.firstOrderOnly, true),
				eq(promoCodes.isActive, true),
				or(isNull(promoCodes.startsAt), lte(promoCodes.startsAt, now)),
				or(isNull(promoCodes.endsAt), gt(promoCodes.endsAt, now))
			)
		)
		.orderBy(desc(promoCodes.percent));
	const best = found.filter((row) => row.percent === found[0].percent);
	return best.sort((a, b) => a.code.localeCompare(b.code, 'sv'))[0] ?? null;
}

/**
 * Keeps the cart's code from being changed or deleted until the order is placed. The cart is
 * locked first, as the owner's change does.
 */
export async function lockCodeOfCart(tx: TenantTx, cartId: string): Promise<void> {
	await tx
		.select({ id: promoCodes.id })
		.from(carts)
		.innerJoin(promoCodes, eq(promoCodes.id, carts.promoCodeId))
		.where(eq(carts.id, cartId))
		.for('share', { of: promoCodes });
}
