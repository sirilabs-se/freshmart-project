// The orders of one account: every read here names the account.
import { and, asc, count, desc, eq, exists, ilike, inArray, or } from 'drizzle-orm';
import { orderFilters, type OrderFilter, type OrderStatus } from '#lib/domain/order.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { orderItems, orders } from '#lib/server/db/schema/index.ts';
import { orderDetails } from './orders.ts';

export const ordersPerPage = 20;
const picturesPerOrder = 5;

/** What an order's number can look like. Anything else in an address is no order. */
const numbers = /^[\p{L}\p{N}-]{1,40}$/u;

/** The id of the account's order with this number, or null. */
export async function ownOrderId(tx: TenantTx, accountId: string, number: string) {
	if (!numbers.test(number)) return null;
	const [order] = await tx
		.select({ id: orders.id })
		.from(orders)
		.where(and(eq(orders.accountId, accountId), eq(orders.number, number)));
	return order?.id ?? null;
}

export async function ownOrder(tx: TenantTx, accountId: string, number: string) {
	const id = await ownOrderId(tx, accountId, number);
	return id ? orderDetails(tx, { id }) : null;
}

/** The lines of orders, in the order the products were added. */
const itemsOf = (tx: TenantTx, orderIds: string[]) =>
	tx
		.select({
			orderId: orderItems.orderId,
			productId: orderItems.productId,
			name: orderItems.name,
			quantity: orderItems.quantity,
			quantityOrdered: orderItems.quantityOrdered
		})
		.from(orderItems)
		.where(inArray(orderItems.orderId, orderIds))
		.orderBy(asc(orderItems.id));

/** What was first ordered, for "Order again". Null: the account has no such order. */
export async function orderedItems(tx: TenantTx, accountId: string, number: string) {
	const id = await ownOrderId(tx, accountId, number);
	return id ? ordered(await itemsOf(tx, [id])) : null;
}

const ordered = (items: Awaited<ReturnType<typeof itemsOf>>) =>
	items.map(({ quantityOrdered, ...item }) => ({ ...item, quantity: quantityOrdered }));

/**
 * A page of the account's orders, newest first. `search` is a cleaned text that is looked for in
 * the order's number and its products' names. `any`: the account has orders at all.
 */
export async function listOrders(
	tx: TenantTx,
	accountId: string,
	{ search, filter, page }: { search: string; filter: OrderFilter; page: number }
) {
	const own = eq(orders.accountId, accountId);
	// %, _ and \ are ordinary characters in a search.
	const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
	const statuses = orderFilters[filter];
	const wanted = and(
		own,
		statuses ? inArray(orders.status, [...statuses]) : undefined,
		search
			? or(
					ilike(orders.number, pattern),
					exists(
						tx
							.select({ id: orderItems.id })
							.from(orderItems)
							.where(and(eq(orderItems.orderId, orders.id), ilike(orderItems.name, pattern)))
					)
				)
			: undefined
	);
	const [{ all }] = await tx.select({ all: count() }).from(orders).where(own);
	const [{ found }] = await tx.select({ found: count() }).from(orders).where(wanted);
	const pages = Math.max(1, Math.ceil(found / ordersPerPage));
	const shown = Math.min(Math.max(1, page), pages);
	const rows = await tx
		.select({
			id: orders.id,
			number: orders.number,
			placedAt: orders.placedAt,
			status: orders.status,
			totalOre: orders.totalOre
		})
		.from(orders)
		.where(wanted)
		.orderBy(desc(orders.placedAt), desc(orders.id))
		.limit(ordersPerPage)
		.offset((shown - 1) * ordersPerPage);
	const items = rows.length
		? await itemsOf(
				tx,
				rows.map((row) => row.id)
			)
		: [];
	return {
		any: all > 0,
		page: shown,
		pages,
		orders: rows.map(({ id, status, ...order }) => {
			// A product that was missing is not part of the order any more.
			const lines = items.filter((item) => item.orderId === id && item.quantity > 0);
			return {
				...order,
				status: status as OrderStatus,
				products: lines.slice(0, picturesPerOrder),
				more: Math.max(0, lines.length - picturesPerOrder)
			};
		})
	};
}

/** The newest delivered order of the account, for "Order again" on the start page. */
export async function lastDelivered(tx: TenantTx, accountId: string) {
	const [order] = await tx
		.select({ id: orders.id, number: orders.number, placedAt: orders.placedAt })
		.from(orders)
		.where(and(eq(orders.accountId, accountId), eq(orders.status, 'delivered')))
		.orderBy(desc(orders.placedAt), desc(orders.id))
		.limit(1);
	if (!order) return null;
	const items = await itemsOf(tx, [order.id]);
	return { number: order.number, placedAt: order.placedAt, items: ordered(items) };
}
