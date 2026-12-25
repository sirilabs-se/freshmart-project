// A customer cancels an order: the order's row is locked, so that the store's next step and this
// one happen one after the other.
import { and, eq, gt } from 'drizzle-orm';
import { canBecome, type CancelReason, type OrderStatus } from '#lib/domain/order.ts';
import type { TenantTx, WithTenant } from '#lib/server/db/tenant.ts';
import { orderEvents, orders } from '#lib/server/db/schema/index.ts';
import type { addMessage } from '#lib/server/notifications/index.ts';
import { hashToken } from '#lib/server/tokens.ts';
import { ownOrderId } from './my-orders.ts';

export type CancelNeeds = { withTenant: WithTenant; addMessage: typeof addMessage };

/** Which order, and by what right: the account's own, or whoever has its private link. */
export type Cancelling = { accountId: string; number: string } | { linkToken: string };

/** `already`: cancelled before. `too-late`: the store has packed it. */
export type CancelOutcome = 'cancelled' | 'already' | 'too-late' | 'not-found';

/**
 * Cancels a locked order, and tells the customer by email. Staff give a name and a reason; a
 * customer neither.
 */
export async function markCancelled(
	tx: TenantTx,
	order: typeof orders.$inferSelect,
	by: {
		actorAccountId: string | null;
		staff?: { name: string; reason: CancelReason };
		now: Date;
	},
	send: typeof addMessage
) {
	const { actorAccountId, staff, now } = by;
	await tx
		.update(orders)
		.set({ status: 'cancelled', cancelReason: staff?.reason ?? null })
		.where(eq(orders.id, order.id));
	await tx.insert(orderEvents).values({
		tenantId: order.tenantId,
		orderId: order.id,
		type: 'cancelled',
		actorAccountId,
		actorName: staff?.name ?? null,
		data: staff ? { reason: staff.reason } : {},
		createdAt: now
	});
	if (order.email) {
		await send(tx, {
			template: 'order-cancelled',
			recipient: order.email,
			locale: order.locale as 'sv' | 'en',
			payload: { number: order.number, totalOre: order.totalOre }
		});
	}
}

export function createCancel({ withTenant, addMessage }: CancelNeeds) {
	async function orderOf(tx: TenantTx, which: Cancelling, placedAfter: Date) {
		if ('linkToken' in which) {
			return and(
				eq(orders.linkTokenHash, hashToken(which.linkToken)),
				gt(orders.placedAt, placedAfter)
			);
		}
		const id = await ownOrderId(tx, which.accountId, which.number);
		return id ? eq(orders.id, id) : null;
	}

	/** `viewer` is who is signed in; `placedAfter` is how old an order a link still reaches. */
	return function cancelOrder(
		storeId: string,
		which: Cancelling,
		{ viewer, now, placedAfter }: { viewer: string | null; now: Date; placedAfter: Date }
	): Promise<CancelOutcome> {
		return withTenant(storeId, async (tx) => {
			const where = await orderOf(tx, which, placedAfter);
			if (!where) return 'not-found';
			const [order] = await tx.select().from(orders).where(where).for('update');
			if (!order) return 'not-found';
			if (order.status === 'cancelled') return 'already';
			if (!canBecome(order.status as OrderStatus, 'cancelled', 'customer')) return 'too-late';

			// With the link, only its owner is known to be who they say.
			const actorAccountId = viewer && viewer === order.accountId ? viewer : null;
			await markCancelled(tx, order, { actorAccountId, now }, addMessage);
			return 'cancelled';
		});
	};
}
