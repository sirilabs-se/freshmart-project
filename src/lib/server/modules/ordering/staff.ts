// What staff see of the store's orders and do with them. Each function takes who does it and
// refuses a customer, whatever the page did before.
import { and, asc, count, desc, eq, gt, ilike, inArray, lte, or, sum } from 'drizzle-orm';
import type { Role } from '#lib/domain/account.ts';
import { amountToCollect, cashAmount } from '#lib/domain/cash.ts';
import { finalVat } from '#lib/domain/delivered-order.ts';
import {
	canBecome,
	canLower,
	commentProblem,
	normalizedNote,
	orderSearch,
	orderStatuses,
	type CancelReason,
	type OrderStatus,
	type PaymentMethod
} from '#lib/domain/order.ts';
import { shopDate } from '#lib/domain/prices.ts';
import { lowering, reducedOrder, type Lowered } from '#lib/domain/reduced-order.ts';
import { lineTotal, totals } from '#lib/domain/totals.ts';
import { vatPercentOn, type VatClass } from '#lib/domain/vat.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { orderEvents, orderItems, orders } from '#lib/server/db/schema/index.ts';
import type { addMessage } from '#lib/server/notifications/index.ts';
import { markCancelled } from './cancel.ts';
import { receiptOf, type StoreSeller } from './receipt.ts';
import { vatRatesOf } from './orders.ts';

export const staffOrdersPerPage = 50;

export type Actor = { accountId: string; role: Role };

/**
 * `changed`: someone acted since the page was shown; `by` is their name, or null for the
 * customer. `not-allowed`: no such step from the order's status. For quantities: `invalid` and
 * `nothing-left` as `lowering` says, `unchanged` if nothing is lowered, and `unsaved` for a step
 * sent with quantities that are not saved.
 */
export type StaffOutcome =
	| { status: 'done' }
	| { status: 'changed'; by: string | null }
	| { status: 'not-allowed' }
	| { status: 'not-found' }
	| { status: 'invalid' | 'nothing-left' | 'unchanged' | 'unsaved' };

/** What saving lower quantities would do. */
export type QuantityPreview = {
	status: 'ok';
	changes: { name: string; from: number; to: number }[];
	oldTotalOre: number;
	newTotalOre: number;
};

export type Quantity = { productId: string; quantity: number };

type Payment = { method: PaymentMethod; amountOre: number };

/** The `data` of the event `payment_corrected`. */
export type Correction = { from: Payment; to: Payment; comment: string };

/** `seen` is the id of the newest event that the page showed. */
type Step = { number: string; seen: string | null; now: Date };

export type StaffNeeds = {
	nameOf: (tx: TenantTx, accountId: string) => Promise<string | null>;
	addMessage: typeof addMessage;
	storeSeller: StoreSeller;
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

export function createStaffOrders({ nameOf, addMessage, storeSeller }: StaffNeeds) {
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
		const items = await linesOf(tx, found.id);
		const lowered = items.some((item) => item.quantity < item.quantityOrdered);
		const events = await tx
			.select({
				id: orderEvents.id,
				type: orderEvents.type,
				actorName: orderEvents.actorName,
				createdAt: orderEvents.createdAt,
				data: orderEvents.data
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
			/** Null unless quantities were lowered. */
			orderedTotalOre: lowered
				? totals({
						lines: items.map((item) => ({ ...item, quantity: item.quantityOrdered })),
						promoPercent: found.promoPercent ?? 0,
						delivery: { savedFeeOre: found.deliveryFeeOre }
					}).totalOre
				: null,
			items: items.map((item) => ({
				productId: item.productId,
				name: item.name,
				sizeText: item.sizeText,
				unitPriceOre: item.unitPriceOre,
				quantity: item.quantity,
				quantityOrdered: item.quantityOrdered,
				lineTotalOre: lineTotal(item)
			})),
			/** Oldest first. An actor without a name is the customer. */
			events: events.map(({ data, ...event }) => ({
				...event,
				changes: event.type === 'quantities' ? (data as { changes: Lowered[] }).changes : null,
				correction: event.type === 'payment_corrected' ? (data as Correction) : null
			})),
			lastEventId: events.at(-1)?.id ?? null
		};
	}

	/** The lines of an order, in the order the products were added. */
	const linesOf = (tx: TenantTx, orderId: string) =>
		tx
			.select({
				id: orderItems.id,
				productId: orderItems.productId,
				name: orderItems.name,
				sizeText: orderItems.sizeText,
				unitPriceOre: orderItems.unitPriceOre,
				vatClass: orderItems.vatClass,
				vatPercent: orderItems.vatPercent,
				quantity: orderItems.quantity,
				quantityOrdered: orderItems.quantityOrdered
			})
			.from(orderItems)
			.where(eq(orderItems.orderId, orderId))
			.orderBy(asc(orderItems.id));

	type What = {
		/** The type of the event that the step adds. */
		event: string;
		allowed: (status: OrderStatus) => boolean;
		/** For a repeat: did the step before do just what is asked now? */
		same?: (orderId: string) => Promise<boolean>;
	};

	/**
	 * Locks the order, so that steps on it happen one after the other. Gives the order if the step
	 * may be taken now, else the outcome. The same step sent twice is done once.
	 */
	async function locked(tx: TenantTx, actor: Actor, what: What, { number, seen }: Step) {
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
				last.type === what.event &&
				last.actorAccountId === actor.accountId &&
				(before?.id ?? null) === seen &&
				(!what.same || (await what.same(found.id)));
			const outcome: StaffOutcome = repeated
				? { status: 'done' }
				: { status: 'changed', by: last?.actorName ?? null };
			return { outcome };
		}
		if (!what.allowed(found.status as OrderStatus)) {
			return { outcome: { status: 'not-allowed' } as const };
		}
		return { found };
	}

	const staffName = async (tx: TenantTx, { accountId }: Actor) =>
		(await nameOf(tx, accountId)) ?? '';

	const becomes = (to: OrderStatus): What => ({
		event: to,
		allowed: (from) => canBecome(from, to, 'staff')
	});

	/** What lowering to these quantities would do, with the order locked. */
	async function quantitiesOf(tx: TenantTx, actor: Actor, step: Step & { quantities: Quantity[] }) {
		const what: What = {
			event: 'quantities',
			allowed: canLower,
			same: async (orderId) => {
				const lines = await linesOf(tx, orderId);
				return step.quantities.every(({ productId, quantity }) =>
					lines.some((line) => line.productId === productId && line.quantity === quantity)
				);
			}
		};
		const { found, outcome } = await locked(tx, actor, what, step);
		if (!found) return { outcome };
		const lines = await linesOf(tx, found.id);
		const result = lowering(lines, step.quantities);
		if ('problem' in result) return { outcome: { status: result.problem } };
		if (!result.changes.length) return { outcome: { status: 'unchanged' } as const };

		const to = new Map(result.changes.map((change) => [change.productId, change.to]));
		const day = shopDate(Temporal.Instant.fromEpochMilliseconds(found.placedAt.getTime()));
		const order = reducedOrder({
			items: lines.map((line) => ({ ...line, quantity: to.get(line.productId) ?? line.quantity })),
			promoPercent: found.promoPercent,
			savedFeeOre: found.deliveryFeeOre,
			// The rate the order was made with: that of the day it was placed.
			deliveryVatPercent: found.deliveryFeeOre
				? vatPercentOn(await vatRatesOf(tx), 'standard', day)
				: 0
		});
		const changes = result.changes.map((change) => {
			const line = lines.find((line) => line.productId === change.productId)!;
			return { ...change, id: line.id, name: line.name };
		});
		return { found, order, changes };
	}

	async function preview(
		tx: TenantTx,
		actor: Actor,
		step: Step & { quantities: Quantity[] }
	): Promise<QuantityPreview | StaffOutcome> {
		const { found, order, changes, outcome } = await quantitiesOf(tx, actor, step);
		if (!found) return outcome;
		return {
			status: 'ok',
			changes: changes.map(({ name, from, to }) => ({ name, from, to })),
			oldTotalOre: found.totalOre,
			newTotalOre: order.totalOre
		};
	}

	/** "Save quantities". One email tells the customer what changed. */
	async function lower(
		tx: TenantTx,
		actor: Actor,
		step: Step & { quantities: Quantity[] }
	): Promise<StaffOutcome> {
		const { found, order, changes, outcome } = await quantitiesOf(tx, actor, step);
		if (!found) return outcome;
		for (const { id, to } of changes) {
			await tx.update(orderItems).set({ quantity: to }).where(eq(orderItems.id, id));
		}
		await tx.update(orders).set(order).where(eq(orders.id, found.id));
		await tx.insert(orderEvents).values({
			tenantId: found.tenantId,
			orderId: found.id,
			type: 'quantities',
			actorAccountId: actor.accountId,
			actorName: await staffName(tx, actor),
			data: { changes: changes.map(({ productId, from, to }) => ({ productId, from, to })) },
			createdAt: step.now
		});
		if (found.email) {
			await addMessage(tx, {
				template: 'order-changed',
				recipient: found.email,
				locale: found.locale as 'sv' | 'en',
				payload: {
					number: found.number,
					totalOre: order.totalOre,
					changes: changes.map(({ name, from, to }) => ({ name, from, to }))
				}
			});
		}
		return { status: 'done' };
	}

	/** "Mark as packed" and "Send out". The customer gets no message. */
	async function move(
		tx: TenantTx,
		actor: Actor,
		step: Step & { to: 'packed' | 'out_for_delivery'; quantities?: Quantity[] }
	): Promise<StaffOutcome> {
		const { found, outcome } = await locked(tx, actor, becomes(step.to), step);
		if (!found) return outcome;
		if (step.quantities?.length) {
			const lines = await linesOf(tx, found.id);
			const saved = step.quantities.every(({ productId, quantity }) =>
				lines.some((line) => line.productId === productId && line.quantity === quantity)
			);
			if (!saved) return { status: 'unsaved' };
		}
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
		const { found, outcome } = await locked(tx, actor, becomes('cancelled'), step);
		if (!found) return outcome;
		const staff = { name: await staffName(tx, actor), reason: step.reason };
		const by = { actorAccountId: actor.accountId, staff, now: step.now };
		await markCancelled(tx, found, by, addMessage);
		return { status: 'done' };
	}

	/** The orders that are out, by postcode and street. */
	async function deliveries(tx: TenantTx, actor: Actor) {
		refuseCustomer(actor);
		const found = await tx
			.select({
				id: orders.id,
				number: orders.number,
				name: orders.name,
				phone: orders.phone,
				street: orders.street,
				details: orders.details,
				postcode: orders.postcode,
				city: orders.city,
				note: orders.note,
				totalOre: orders.totalOre
			})
			.from(orders)
			.where(eq(orders.status, 'out_for_delivery'))
			.orderBy(asc(orders.postcode), asc(orders.street), asc(orders.id));
		const events = found.length
			? await tx
					.select({ id: orderEvents.id, orderId: orderEvents.orderId })
					.from(orderEvents)
					.where(
						inArray(
							orderEvents.orderId,
							found.map((row) => row.id)
						)
					)
					.orderBy(asc(orderEvents.id))
			: [];
		// The last one of each order wins.
		const newest = new Map(events.map((event) => [event.orderId, event.id]));
		return found.map(({ id, ...row }) => ({
			...row,
			cashOre: cashAmount(row.totalOre).roundedOre,
			lastEventId: newest.get(id) ?? null
		}));
	}

	const newestData = async (tx: TenantTx, orderId: string) => {
		const [last] = await tx
			.select({ data: orderEvents.data })
			.from(orderEvents)
			.where(eq(orderEvents.orderId, orderId))
			.orderBy(desc(orderEvents.id))
			.limit(1);
		return last.data;
	};

	/**
	 * "Confirm paid": delivered and paid in one step. The amount is worked out here, and VAT is
	 * made final with the rates of the day.
	 */
	async function deliver(
		tx: TenantTx,
		actor: Actor,
		step: Step & { method: PaymentMethod }
	): Promise<StaffOutcome> {
		const what: What = {
			...becomes('delivered'),
			same: async (orderId) => ((await newestData(tx, orderId)) as Payment).method === step.method
		};
		const { found, outcome } = await locked(tx, actor, what, step);
		if (!found) return outcome;
		const lines = await linesOf(tx, found.id);
		const { percents, vatLines } = finalVat({
			items: lines.map((line) => ({ ...line, vatClass: line.vatClass as VatClass })),
			rates: await vatRatesOf(tx),
			deliveredAt: step.now,
			discountOre: found.discountOre,
			deliveryOre: found.deliveryFeeOre
		});
		for (const [index, line] of lines.entries()) {
			if (percents[index] === line.vatPercent) continue;
			await tx
				.update(orderItems)
				.set({ vatPercent: percents[index] })
				.where(eq(orderItems.id, line.id));
		}
		const amountOre = amountToCollect(step.method, found.totalOre);
		await tx
			.update(orders)
			.set({
				status: 'delivered',
				paymentStatus: 'paid',
				paymentMethod: step.method,
				collectedOre: amountOre,
				paidAt: step.now,
				collectedBy: actor.accountId,
				vatLines,
				seller: await storeSeller(tx)
			})
			.where(eq(orders.id, found.id));
		await tx.insert(orderEvents).values({
			tenantId: found.tenantId,
			orderId: found.id,
			type: 'delivered',
			actorAccountId: actor.accountId,
			actorName: await staffName(tx, actor),
			data: { method: step.method, amountOre } satisfies Payment,
			createdAt: step.now
		});
		if (found.email) await sendReceipt(tx, found.id, found.email, found.locale as 'sv' | 'en');
		return { status: 'done' };
	}

	/** The receipt, in the delivery's transaction: one for one delivery. */
	async function sendReceipt(
		tx: TenantTx,
		orderId: string,
		recipient: string,
		locale: 'sv' | 'en'
	) {
		const receipt = await receiptOf(tx, { id: orderId }, storeSeller);
		const { deliveredAt, correctedAt, ...rest } = receipt!;
		// A new order has no correction.
		void correctedAt;
		await addMessage(tx, {
			template: 'order-receipt',
			recipient,
			locale,
			payload: { ...rest, deliveredAt: deliveredAt.toISOString() }
		});
	}

	/** "Correct payment", for owners: the method and amount. Who took it, when and VAT stay. */
	async function correctPayment(
		tx: TenantTx,
		actor: Actor,
		step: Step & { method: PaymentMethod; comment: string }
	): Promise<StaffOutcome> {
		refuseCustomer(actor);
		if (actor.role !== 'owner') throw new Error('Only an owner may do this');
		const comment = normalizedNote(step.comment);
		if (commentProblem(comment)) return { status: 'invalid' };
		const what: What = {
			event: 'payment_corrected',
			allowed: (status) => status === 'delivered',
			same: async (orderId) => {
				const last = (await newestData(tx, orderId)) as Correction;
				return last.to.method === step.method && last.comment === comment;
			}
		};
		const { found, outcome } = await locked(tx, actor, what, step);
		if (!found) return outcome;
		if (found.paymentMethod === step.method) return { status: 'unchanged' };
		const amountOre = amountToCollect(step.method, found.totalOre);
		await tx
			.update(orders)
			.set({ paymentMethod: step.method, collectedOre: amountOre })
			.where(eq(orders.id, found.id));
		const data: Correction = {
			from: { method: found.paymentMethod as PaymentMethod, amountOre: found.collectedOre! },
			to: { method: step.method, amountOre },
			comment
		};
		await tx.insert(orderEvents).values({
			tenantId: found.tenantId,
			orderId: found.id,
			type: 'payment_corrected',
			actorAccountId: actor.accountId,
			actorName: await staffName(tx, actor),
			data,
			createdAt: step.now
		});
		return { status: 'done' };
	}

	return {
		list,
		arrivals,
		order,
		deliveries,
		move,
		deliver,
		correctPayment,
		cancel,
		preview,
		lower
	};
}
