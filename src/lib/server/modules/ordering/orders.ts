// Reads and writes of orders.
import { and, asc, eq, gt, gte, isNull, ne, or, sql } from 'drizzle-orm';
import type { OrderStatus } from '#lib/domain/order.ts';
import { lineTotal } from '#lib/domain/totals.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { orderEvents, orderItems, orders, vatRates } from '#lib/server/db/schema/index.ts';
import type { VatClass, VatRate } from '#lib/domain/vat.ts';

const tenant = sql`current_setting('app.tenant_id')::uuid`;
const day = 24 * 60 * 60_000;

/** What an order answers with. */
const summary = {
	id: orders.id,
	number: orders.number,
	placedAt: orders.placedAt,
	subtotalOre: orders.subtotalOre,
	discountOre: orders.discountOre,
	deliveryOre: orders.deliveryFeeOre,
	totalOre: orders.totalOre
};

/** The order that was made with this key, or null. */
export async function orderByKey(tx: TenantTx, keyHash: string) {
	const [order] = await tx.select(summary).from(orders).where(eq(orders.idempotencyKey, keyHash));
	return order ?? null;
}

/** An order with its lines, as its page and its email show it, or null. */
export async function orderDetails(
	tx: TenantTx,
	found: { id: string } | { linkTokenHash: string; placedAfter: Date }
) {
	const [order] = await tx
		.select({
			id: orders.id,
			number: orders.number,
			placedAt: orders.placedAt,
			status: orders.status,
			paymentStatus: orders.paymentStatus,
			paymentMethod: orders.paymentMethod,
			collectedOre: orders.collectedOre,
			name: orders.name,
			email: orders.email,
			phone: orders.phone,
			street: orders.street,
			details: orders.details,
			postcode: orders.postcode,
			city: orders.city,
			note: orders.note,
			deliveryText: orders.deliveryText,
			promoCode: orders.promoCode,
			subtotalOre: orders.subtotalOre,
			discountOre: orders.discountOre,
			deliveryOre: orders.deliveryFeeOre,
			totalOre: orders.totalOre,
			vatLines: orders.vatLines
		})
		.from(orders)
		.where(
			'id' in found
				? eq(orders.id, found.id)
				: and(eq(orders.linkTokenHash, found.linkTokenHash), gt(orders.placedAt, found.placedAfter))
		);
	if (!order) return null;
	const items = await tx
		.select({
			name: orderItems.name,
			sizeText: orderItems.sizeText,
			unitPriceOre: orderItems.unitPriceOre,
			quantity: orderItems.quantity,
			quantityOrdered: orderItems.quantityOrdered
		})
		.from(orderItems)
		.where(eq(orderItems.orderId, order.id))
		.orderBy(asc(orderItems.id));
	return {
		...order,
		status: order.status as OrderStatus,
		paymentMethod: order.paymentMethod as 'cash' | 'card' | null,
		items: items.map((item) => ({ ...item, lineTotalOre: lineTotal(item) }))
	};
}

export type OrderDetails = NonNullable<Awaited<ReturnType<typeof orderDetails>>>;

type NewOrder = Omit<typeof orders.$inferInsert, 'id' | 'tenantId'>;
type NewItem = Omit<typeof orderItems.$inferInsert, 'id' | 'tenantId' | 'orderId'>;

/** Saves the order, its lines and the event "placed". */
export async function addOrder(tx: TenantTx, order: NewOrder, items: NewItem[]) {
	const [added] = await tx
		.insert(orders)
		.values({ ...order, tenantId: tenant })
		.returning(summary);
	await tx
		.insert(orderItems)
		.values(items.map((item) => ({ ...item, tenantId: tenant, orderId: added.id })));
	await tx.insert(orderEvents).values({
		tenantId: tenant,
		orderId: added.id,
		type: 'placed',
		actorAccountId: order.accountId,
		createdAt: order.placedAt
	});
	return added;
}

export async function vatRatesOf(tx: TenantTx): Promise<VatRate[]> {
	const rows = await tx.select().from(vatRates);
	return rows.map((row) => ({
		vatClass: row.vatClass as VatClass,
		percent: row.percent,
		validFrom: Temporal.PlainDate.from(row.validFrom),
		validTo: row.validTo ? Temporal.PlainDate.from(row.validTo) : null
	}));
}

/**
 * True if the store has an order that was not cancelled, by this account or by a guest with this
 * email.
 */
export async function hasEarlierOrder(
	tx: TenantTx,
	accountId: string,
	email: string
): Promise<boolean> {
	const [order] = await tx
		.select({ id: orders.id })
		.from(orders)
		.where(
			and(
				ne(orders.status, 'cancelled'),
				or(eq(orders.accountId, accountId), and(isNull(orders.accountId), eq(orders.email, email)))
			)
		)
		.limit(1);
	return !!order;
}

/**
 * The units of each product ordered in the branch in the last 30 days, cancelled orders left out.
 */
export async function unitsOrdered(
	tx: TenantTx,
	branchId: string,
	now: Date
): Promise<Map<string, number>> {
	const rows = await tx
		.select({
			productId: orderItems.productId,
			units: sql<number>`sum(${orderItems.quantityOrdered})::int`
		})
		.from(orderItems)
		.innerJoin(orders, eq(orders.id, orderItems.orderId))
		.where(
			and(
				eq(orders.branchId, branchId),
				ne(orders.status, 'cancelled'),
				gte(orders.placedAt, new Date(now.getTime() - 30 * day))
			)
		)
		.groupBy(orderItems.productId);
	return new Map(rows.map((row) => [row.productId, row.units]));
}
