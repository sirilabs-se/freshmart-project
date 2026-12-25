// What staff see of the store's orders and do with them. Each function takes who does it and
// refuses a customer, whatever the page did before.
import { and, asc, count, desc, eq, gt, ilike, inArray, lte, or, sum } from 'drizzle-orm';
import type { Role } from '#lib/domain/account.ts';
import { cashAmount } from '#lib/domain/cash.ts';
import {
	canBecome,
	orderSearch,
	orderStatuses,
	type CancelReason,
	type OrderStatus
} from '#lib/domain/order.ts';
import { lineTotal } from '#lib/domain/totals.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { orderEvents, orderItems, orders } from '#lib/server/db/schema/index.ts';
import type { addMessage } from '#lib/server/notifications/index.ts';
import { markCancelled } from './cancel.ts';

export const staffOrdersPerPage = 50;

export type Actor = { accountId: string; role: Role };

/**
 * `changed`: someone acted since the page was shown; `by` is their name, or null for the
 * customer. `not-allowed`: no such step from the order's status.
 */
export type StaffOutcome =
	| { status: 'done' }
	| { status: 'changed'; by: string | null }
	| { status: 'not-allowed' }
	| { status: 'not-found' };

/** `seen` is the id of the newest event that the page showed. */
type Step = { number: string; seen: string | null; now: Date };

export type StaffNeeds = {
	nameOf: (tx: TenantTx, accountId: string) => Promise<string | null>;
	addMessage: typeof addMessage;
};

const numbers = /^[\p{L}\p{N}-]{1,40}$/u;
/** Before every id. */
const noId = '00000000-0000-0000-0000-000000000000';

function refuseCustomer({ role }: Actor) {
	if (role !== 'staff' && role !== 'owner') throw new Error('Only staff may do this');
}

/** %, _ and \ are ordinary characters in a search. */
const contains = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

function matching(search: string) {
	const { text, number, phone } = orderSearch(search);
	if (!text) return undefined;
	return or(
		ilike(orders.name, contains(text)),
		number ? ilike(orders.number, contains(number)) : undefined,
		phone ? ilike(orders.phone, contains(phone)) : undefined
	);
}

export function createStaffOrders({ nameOf, addMessage }: StaffNeeds) {
	/**
	 * A page of one tab, and how many each tab has. New: the oldest first; the others the newest.
	 * `newest` is the last order that the answer covers, for `arrivals`. An order's id is made
	 * while the store's order number is held, so a later order has a later id.
	 */
	async function list(
		tx: TenantTx,
		actor: Actor,
		{ tab, search, page }: { tab: OrderStatus; search: string; page: number }
	) {
		refuseCustomer(actor);
		const [last] = await tx
			.select({ id: orders.id })
			.from(orders)
			.orderBy(desc(orders.id))
			.limit(1);
		const newest = last?.id ?? noId;
		const wanted = and(lte(orders.id, newest), matching(search));
		const found = await tx
			.select({ status: orders.status, orders: count() })
			.from(orders)
			.where(wanted)
			.groupBy(orders.status);
		const counts = Object.fromEntries(
			orderStatuses.map((status) => [
				status,
				found.find((row) => row.status === status)?.orders ?? 0
			])
		) as Record<OrderStatus, number>;
		const pages = Math.max(1, Math.ceil(counts[tab] / staffOrdersPerPage));
		const shown = Math.min(Math.max(1, page), pages);
		const way = tab === 'placed' ? asc : desc;
		const rows = await tx
			.select({
				id: orders.id,
				number: orders.number,
				placedAt: orders.placedAt,
				name: orders.name,
				postcode: orders.postcode,
				totalOre: orders.totalOre,
				note: orders.note
			})
			.from(orders)
			.where(and(wanted, eq(orders.status, tab)))
			.orderBy(way(orders.placedAt), way(orders.id))
			.limit(staffOrdersPerPage)
			.offset((shown - 1) * staffOrdersPerPage);
		const items = rows.length
			? await tx
					.select({ orderId: orderItems.orderId, items: sum(orderItems.quantity).mapWith(Number) })
					.from(orderItems)
					.where(
						inArray(
							orderItems.orderId,
							rows.map((row) => row.id)
						)
					)
					.groupBy(orderItems.orderId)
			: [];
		return {
			newest,
			counts,
			page: shown,
			pages,
			orders: rows.map(({ id, note, ...row }) => ({
				...row,
				hasNote: !!note,
				items: items.find((item) => item.orderId === id)?.items ?? 0
			}))
		};
	}

	/** How many new orders have come after `newest`. */
	async function arrivals(tx: TenantTx, actor: Actor, newest: string) {
		refuseCustomer(actor);
		const [found] = await tx
			.select({ orders: count() })
			.from(orders)
			.where(and(gt(orders.id, newest), eq(orders.status, 'placed')));
		return found.orders;
	}

	async function order(tx: TenantTx, actor: Actor, number: string) {
		refuseCustomer(actor);
		if (!numbers.test(number)) return null;
		const [found] = await tx.select().from(orders).where(eq(orders.number, number));
		if (!found) return null;
		const items = await tx
			.select({
				name: orderItems.name,
				sizeText: orderItems.sizeText,
				unitPriceOre: orderItems.unitPriceOre,
				quantity: orderItems.quantity
			})
			.from(orderItems)
			.where(eq(orderItems.orderId, found.id))
			.orderBy(asc(orderItems.id));
		const events = await tx
			.select({
				id: orderEvents.id,
				type: orderEvents.type,
				actorName: orderEvents.actorName,
				createdAt: orderEvents.createdAt
			})
			.from(orderEvents)
			.where(eq(orderEvents.orderId, found.id))
			.orderBy(asc(orderEvents.id));
		// Only what the page shows: no tokens, keys or email address.
		return {
			number: found.number,
			status: found.status as OrderStatus,
			placedAt: found.placedAt,
			name: found.name,
			phone: found.phone,
			street: found.street,
			details: found.details,
			postcode: found.postcode,
			city: found.city,
			note: found.note,
			promoCode: found.promoCode,
			promoPercent: found.promoPercent,
			subtotalOre: found.subtotalOre,
			discountOre: found.discountOre,
			deliveryFeeOre: found.deliveryFeeOre,
			totalOre: found.totalOre,
			cashOre: cashAmount(found.totalOre).roundedOre,
			paymentMethod: found.paymentMethod as 'cash' | 'card' | null,
			collectedOre: found.collectedOre,
			paidAt: found.paidAt,
			cancelReason: found.cancelReason as CancelReason | null,
			items: items.map((item) => ({ ...item, lineTotalOre: lineTotal(item) })),
			/** Oldest first. An actor without a name is the customer. */
			events,
			lastEventId: events.at(-1)?.id ?? null
		};
	}

	/**
	 * Locks the order, so that steps on it happen one after the other. Gives the order if `to` may
	 * be taken now, else the outcome. The same step sent twice is done once.
	 */
	async function locked(tx: TenantTx, actor: Actor, to: OrderStatus, { number, seen }: Step) {
		refuseCustomer(actor);
		if (!numbers.test(number)) return { outcome: { status: 'not-found' } as const };
		const [found] = await tx.select().from(orders).where(eq(orders.number, number)).for('update');
		if (!found) return { outcome: { status: 'not-found' } as const };
		const [last, before] = await tx
			.select({
				id: orderEvents.id,
				type: orderEvents.type,
				actorAccountId: orderEvents.actorAccountId,
				actorName: orderEvents.actorName
			})
			.from(orderEvents)
			.where(eq(orderEvents.orderId, found.id))
			.orderBy(desc(orderEvents.id))
			.limit(2);
		if ((last?.id ?? null) !== seen) {
			const repeated =
				last.type === to &&
				last.actorAccountId === actor.accountId &&
				(before?.id ?? null) === seen;
			const outcome: StaffOutcome = repeated
				? { status: 'done' }
				: { status: 'changed', by: last?.actorName ?? null };
			return { outcome };
		}
		if (!canBecome(found.status as OrderStatus, to, 'staff')) {
			return { outcome: { status: 'not-allowed' } as const };
		}
		return { found };
	}

	const staffName = async (tx: TenantTx, { accountId }: Actor) =>
		(await nameOf(tx, accountId)) ?? '';

	/** "Mark as packed" and "Send out". The customer gets no message. */
	async function move(
		tx: TenantTx,
		actor: Actor,
		step: Step & { to: 'packed' | 'out_for_delivery' }
	): Promise<StaffOutcome> {
		const { found, outcome } = await locked(tx, actor, step.to, step);
		if (!found) return outcome;
		await tx.update(orders).set({ status: step.to }).where(eq(orders.id, found.id));
		await tx.insert(orderEvents).values({
			tenantId: found.tenantId,
			orderId: found.id,
			type: step.to,
			actorAccountId: actor.accountId,
			actorName: await staffName(tx, actor),
			createdAt: step.now
		});
		return { status: 'done' };
	}

	async function cancel(
		tx: TenantTx,
		actor: Actor,
		step: Step & { reason: CancelReason }
	): Promise<StaffOutcome> {
		const { found, outcome } = await locked(tx, actor, 'cancelled', step);
		if (!found) return outcome;
		const staff = { name: await staffName(tx, actor), reason: step.reason };
		const by = { actorAccountId: actor.accountId, staff, now: step.now };
		await markCancelled(tx, found, by, addMessage);
		return { status: 'done' };
	}

	return { list, arrivals, order, move, cancel };
}
