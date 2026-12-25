// One cart and its lines. Whoever changes a cart locks it first, so that changes at the same
// moment are made one after the other. An account's cart needs the account locked before that.
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { maxLines, maxQuantity } from '#lib/domain/cart.ts';
import { guestCartLifeMs } from '#lib/domain/retention.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { cartItems, carts } from '#lib/server/db/schema/index.ts';
import { hashToken } from '#lib/server/tokens.ts';

/** Whose cart: the account's, or that of the guest who holds the token. */
export type Owner = { accountId: string } | { token: string };

const tenant = sql`current_setting('app.tenant_id')::uuid`;

const owned = (owner: Owner, branchId: string, now: Date) =>
	and(
		eq(carts.branchId, branchId),
		'accountId' in owner
			? eq(carts.accountId, owner.accountId)
			: and(
					eq(carts.tokenHash, hashToken(owner.token)),
					// The job that deletes old carts may not have run.
					gt(carts.updatedAt, new Date(now.getTime() - guestCartLifeMs))
				)
	);

export async function findCart(tx: TenantTx, owner: Owner, branchId: string, now: Date) {
	const [cart] = await tx
		.select({ id: carts.id })
		.from(carts)
		.where(owned(owner, branchId, now));
	return cart?.id ?? null;
}

/** As `findCart`, and locks it until the transaction ends. */
export async function lockCart(tx: TenantTx, owner: Owner, branchId: string, now: Date) {
	const [cart] = await tx
		.select({ id: carts.id })
		.from(carts)
		.where(owned(owner, branchId, now))
		.for('update');
	return cart?.id ?? null;
}

/** The owner's cart, locked, made if there is none. */
export async function lockOrAddCart(tx: TenantTx, owner: Owner, branchId: string, now: Date) {
	await tx
		.insert(carts)
		.values({
			tenantId: tenant,
			branchId,
			...('accountId' in owner
				? { accountId: owner.accountId }
				: { tokenHash: hashToken(owner.token) }),
			updatedAt: now
		})
		.onConflictDoNothing();
	return lockCart(tx, owner, branchId, now);
}

/** The lines, in the order the products were added. */
export const linesOf = (tx: TenantTx, cartId: string) =>
	tx
		.select({ productId: cartItems.productId, quantity: cartItems.quantity })
		.from(cartItems)
		.where(eq(cartItems.cartId, cartId))
		.orderBy(asc(cartItems.id));

const line = (cartId: string, productId: string) =>
	and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId));

export async function setQuantity(
	tx: TenantTx,
	cartId: string,
	productId: string,
	quantity: number
) {
	await tx.update(cartItems).set({ quantity }).where(line(cartId, productId));
}

export async function addLine(tx: TenantTx, cartId: string, productId: string, quantity: number) {
	await tx.insert(cartItems).values({ tenantId: tenant, cartId, productId, quantity });
}

export async function removeLine(tx: TenantTx, cartId: string, productId: string) {
	await tx.delete(cartItems).where(line(cartId, productId));
}

export async function removeLines(tx: TenantTx, cartId: string) {
	await tx.delete(cartItems).where(eq(cartItems.cartId, cartId));
}

export async function setCode(tx: TenantTx, cartId: string, promoCodeId: string | null) {
	await tx.update(carts).set({ promoCodeId }).where(eq(carts.id, cartId));
}

const codeIdOf = async (tx: TenantTx, cartId: string) =>
	(await tx.select({ id: carts.promoCodeId }).from(carts).where(eq(carts.id, cartId)))[0]?.id ??
	null;

/** Notes a change: the cart and its cookie last from here. */
export async function touch(tx: TenantTx, cartId: string, now: Date) {
	await tx.update(carts).set({ updatedAt: now }).where(eq(carts.id, cartId));
}

/**
 * Adds the guest's cart to the account's and deletes it: quantities are summed up to 99. The
 * account's cart keeps its own promo code, or takes the guest's if it has none. A second call with
 * the same token finds nothing. The account must be locked.
 */
export async function mergeInto(
	tx: TenantTx,
	accountId: string,
	token: string,
	branchId: string,
	now: Date
) {
	const guest = await lockCart(tx, { token }, branchId, now);
	if (!guest) return;
	const added = await linesOf(tx, guest);
	const code = await codeIdOf(tx, guest);
	if (added.length || code) {
		const cart = await lockOrAddCart(tx, { accountId }, branchId, now);
		const have = new Map((await linesOf(tx, cart)).map((l) => [l.productId, l.quantity]));
		for (const { productId, quantity } of added) {
			const before = have.get(productId);
			if (before !== undefined) {
				await setQuantity(tx, cart, productId, Math.min(before + quantity, maxQuantity));
			} else if (have.size < maxLines) {
				await addLine(tx, cart, productId, quantity);
				have.set(productId, quantity);
			}
		}
		if (code && !(await codeIdOf(tx, cart))) await setCode(tx, cart, code);
		await touch(tx, cart, now);
	}
	await tx.delete(carts).where(eq(carts.id, guest));
}
