import { and, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import {
	accountCartLifeMonths,
	guestCartLifeMs,
	monthsBefore,
	orderContactKeptMonths,
	ordersDeletedBefore
} from '#lib/domain/retention.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { carts, orderEvents, orders } from '#lib/server/db/schema/index.ts';

/**
 * Deletes old carts, empties the contact details of orders that ended a year ago and deletes
 * orders the law no longer asks for (docs/data-model.md, Keeping and deleting data).
 */
export async function cleanUp(tx: TenantTx, now: Date): Promise<void> {
	const guestsBefore = new Date(now.getTime() - guestCartLifeMs);
	const accountsBefore = monthsBefore(now, accountCartLifeMonths);
	await tx
		.delete(carts)
		.where(
			or(
				and(isNull(carts.accountId), lt(carts.updatedAt, guestsBefore)),
				and(isNotNull(carts.accountId), lt(carts.updatedAt, accountsBefore))
			)
		);

	// When an order ended: its delivery or cancellation, and if it never got that far, when it
	// was placed.
	const ended = sql`coalesce(
		(select max(${orderEvents.createdAt}) from ${orderEvents}
			where ${orderEvents.orderId} = ${orders.id}
			and ${inArray(orderEvents.type, ['delivered', 'cancelled'])}),
		${orders.placedAt})`;

	// Its lines and events go with it.
	await tx.delete(orders).where(sql`${ended} < ${ordersDeletedBefore(now).toISOString()}`);
	await tx
		.update(orders)
		.set({ phone: null, email: null, details: null, note: null })
		.where(
			and(
				sql`${ended} < ${monthsBefore(now, orderContactKeptMonths).toISOString()}`,
				or(
					isNotNull(orders.phone),
					isNotNull(orders.email),
					isNotNull(orders.details),
					isNotNull(orders.note)
				)
			)
		);
}
