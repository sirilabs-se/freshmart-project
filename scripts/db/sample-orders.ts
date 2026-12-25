// One order in each status for a store's sample customer, added once. Numbers come from the
// store's counter, as for any order. Nothing is sent about them.
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { cartSums } from '#lib/domain/cart.ts';
import { formatSize } from '#lib/domain/format-product.ts';
import { shopDate } from '#lib/domain/prices.ts';
import { vatLines, vatPercentOn, type VatClass } from '#lib/domain/vat.ts';
import type { OrderStatus } from '#lib/domain/order.ts';
import {
	branchProducts,
	orderEvents,
	orderItems,
	orders,
	products,
	tenantSettings,
	vatRates
} from '#lib/server/db/schema/index.ts';
import type { SampleStore } from './sample-data/stores.ts';

/** How many days ago each was placed, oldest first, so that the numbers follow the dates. */
const samples: [OrderStatus, number][] = [
	['cancelled', 20],
	['delivered', 12],
	['out_for_delivery', 2],
	['packed', 1],
	['placed', 0]
];
const steps: OrderStatus[] = ['placed', 'packed', 'out_for_delivery', 'delivered'];

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

export async function addSampleOrders(
	tx: NodePgDatabase,
	{ tenantId, branchId, accountId }: { tenantId: string; branchId: string; accountId: string },
	store: SampleStore,
	email: string,
	/** Who has packed, sent, delivered and cancelled. */
	staff: { accountId: string; name: string },
	now: Temporal.Instant
) {
	const by = { actorAccountId: staff.accountId, actorName: staff.name };
	const sold = await tx
		.select({ product: products, priceOre: branchProducts.priceOre })
		.from(products)
		.innerJoin(
			branchProducts,
			and(eq(branchProducts.productId, products.id), eq(branchProducts.branchId, branchId))
		)
		.where(and(eq(products.tenantId, tenantId), eq(products.status, 'active')))
		.orderBy(products.slug);
	const rates = (await tx.select().from(vatRates)).map((rate) => ({
		vatClass: rate.vatClass as VatClass,
		percent: rate.percent,
		validFrom: Temporal.PlainDate.from(rate.validFrom),
		validTo: rate.validTo ? Temporal.PlainDate.from(rate.validTo) : null
	}));
	const address = store.customer.addresses[0];
	const locale = store.settings.defaultLocale;

	for (const [index, [status, daysAgo]] of samples.entries()) {
		// Never a real key: it only says that this sample order is there.
		const idempotencyKey = sha(`sample-order:${status}`);
		const [existing] = await tx
			.select({ id: orders.id })
			.from(orders)
			.where(and(eq(orders.tenantId, tenantId), eq(orders.idempotencyKey, idempotencyKey)));
		if (existing) {
			// An order from before the sample staff: only staff take these steps.
			await tx
				.update(orderEvents)
				.set(by)
				.where(
					and(
						eq(orderEvents.orderId, existing.id),
						isNull(orderEvents.actorName),
						inArray(orderEvents.type, ['packed', 'out_for_delivery', 'delivered'])
					)
				);
			continue;
		}

		// Three different products each, round the store's range: a small store has few.
		const lines = Array.from({ length: Math.min(3, sold.length) }, (_, line) => {
			const { product, priceOre } = sold[(index * 3 + line) % sold.length];
			return { product, unitPriceOre: priceOre, quantity: line === 0 ? 2 : 1 };
		});
		const { lineTotalsOre, subtotalOre, discountOre, deliveryOre, totalOre } = cartSums(lines, {
			feeOre: store.branch.deliveryFeeOre,
			freeFromOre: store.branch.freeDeliveryFromOre
		});
		const [{ next, prefix }] = await tx
			.update(tenantSettings)
			.set({ nextOrderNumber: sql`${tenantSettings.nextOrderNumber} + 1` })
			.where(eq(tenantSettings.tenantId, tenantId))
			.returning({ next: tenantSettings.nextOrderNumber, prefix: tenantSettings.orderPrefix });
		const at = (hours: number) =>
			new Date(now.epochMilliseconds - (daysAgo * 24 - hours) * 60 * 60_000 - 60 * 60_000);
		const delivered = status === 'delivered';
		// The rates of the day it was placed.
		const day = shopDate(Temporal.Instant.fromEpochMilliseconds(at(0).getTime()));
		const vatPercent = (line: (typeof lines)[number]) =>
			vatPercentOn(rates, line.product.vatClass as VatClass, day);

		const [order] = await tx
			.insert(orders)
			.values({
				tenantId,
				branchId,
				accountId,
				number: `${prefix}${String(next - 1).padStart(6, '0')}`,
				idempotencyKey,
				// Nobody has the link of a sample order.
				linkTokenHash: sha(randomBytes(32).toString('base64url')),
				placedAt: at(0),
				status,
				paymentStatus: delivered ? 'paid' : 'unpaid',
				paymentMethod: delivered ? 'card' : null,
				collectedOre: delivered ? totalOre : null,
				paidAt: delivered ? at((steps.length - 1) / 4) : null,
				collectedBy: delivered ? staff.accountId : null,
				cancelReason: status === 'cancelled' ? 'customer_asked' : null,
				name: `${store.customer.firstName} ${store.customer.lastName}`,
				email,
				phone: store.customer.phone,
				street: address.street,
				details: address.details,
				postcode: address.postcode,
				city: address.city,
				deliveryText: store.branch.deliveryText,
				subtotalOre,
				discountOre,
				deliveryFeeOre: deliveryOre,
				totalOre,
				vatLines: vatLines({
					lines: lines.map((line, i) => ({
						amountOre: lineTotalsOre[i]!,
						vatPercent: vatPercent(line)
					})),
					discountOre,
					deliveryOre,
					deliveryVatPercent: vatPercentOn(rates, 'standard', day)
				}),
				locale
			})
			.returning({ id: orders.id });

		await tx.insert(orderItems).values(
			lines.map((line) => ({
				tenantId,
				orderId: order.id,
				productId: line.product.id,
				name: line.product.name,
				sizeText: formatSize(
					line.product.netQuantity!,
					line.product.netUnit as Parameters<typeof formatSize>[1],
					locale
				),
				unitPriceOre: line.unitPriceOre,
				vatClass: line.product.vatClass,
				vatPercent: vatPercent(line),
				quantityOrdered: line.quantity,
				quantity: line.quantity
			}))
		);
		const events: OrderStatus[] =
			status === 'cancelled' ? ['placed', 'cancelled'] : steps.slice(0, steps.indexOf(status) + 1);
		await tx.insert(orderEvents).values(
			events.map((type, i) => ({
				tenantId,
				orderId: order.id,
				type,
				...(type === 'placed' ? { actorAccountId: accountId } : by),
				data: type === 'cancelled' ? { reason: 'customer_asked' } : {},
				createdAt: at(i / 4)
			}))
		);
	}
}
