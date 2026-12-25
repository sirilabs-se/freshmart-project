// The receipt of a delivered order. The email and the page are both written from this, so that
// they say the same.
import { and, asc, desc, eq, gt } from 'drizzle-orm';
import type { PaymentMethod } from '#lib/domain/order.ts';
import { roundingOf, type Receipt, type Seller } from '#lib/domain/receipt.ts';
import { lineTotal } from '#lib/domain/totals.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { orderEvents, orderItems, orders } from '#lib/server/db/schema/index.ts';

/** The store's details as they are now. */
export type StoreSeller = (tx: TenantTx) => Promise<Seller>;

export type ShownReceipt = Receipt & { correctedAt: Date | null };

/** Null unless the order is delivered. The caller has checked that it may be seen. */
export async function receiptOf(
	tx: TenantTx,
	found: { id: string } | { linkTokenHash: string; placedAfter: Date },
	storeSeller: StoreSeller
): Promise<ShownReceipt | null> {
	const [order] = await tx
		.select()
		.from(orders)
		.where(
			'id' in found
				? eq(orders.id, found.id)
				: and(eq(orders.linkTokenHash, found.linkTokenHash), gt(orders.placedAt, found.placedAfter))
		);
	if (order?.status !== 'delivered') return null;
	const items = await tx
		.select({
			name: orderItems.name,
			sizeText: orderItems.sizeText,
			quantity: orderItems.quantity,
			unitPriceOre: orderItems.unitPriceOre
		})
		.from(orderItems)
		.where(and(eq(orderItems.orderId, order.id), gt(orderItems.quantity, 0)))
		.orderBy(asc(orderItems.id));
	const [corrected] = await tx
		.select({ at: orderEvents.createdAt })
		.from(orderEvents)
		.where(and(eq(orderEvents.orderId, order.id), eq(orderEvents.type, 'payment_corrected')))
		.orderBy(desc(orderEvents.id))
		.limit(1);
	return {
		number: order.number,
		// Set at delivery; a correction leaves it.
		deliveredAt: order.paidAt!,
		items: items.map((item) => ({ ...item, totalOre: lineTotal(item) })),
		subtotalOre: order.subtotalOre,
		discountOre: order.discountOre,
		promoCode: order.promoCode,
		deliveryOre: order.deliveryFeeOre,
		totalOre: order.totalOre,
		vatLines: order.vatLines,
		method: order.paymentMethod as PaymentMethod,
		paidOre: order.collectedOre!,
		roundingOre: roundingOf(order.collectedOre!, order.totalOre),
		// An order delivered before receipts has no copy.
		seller: order.seller ?? (await storeSeller(tx)),
		correctedAt: corrected?.at ?? null
	};
}
