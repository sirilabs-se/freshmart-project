// The totals of a cart or an order (docs/data-model.md, Calculations).
import { assertCount, assertOre, divide } from './money.ts';

export type Line = { unitPriceOre: number; quantity: number };

/**
 * How delivery is charged: worked out from the branch's fee and limit (an empty limit means
 * delivery is never free), or, when staff remove products, the fee saved on the order.
 */
export type DeliveryCharge =
	{ feeOre: number; freeFromOre: number | null } | { savedFeeOre: number };

export type Totals = {
	subtotalOre: number;
	discountOre: number;
	deliveryOre: number;
	totalOre: number;
	/** How much more is needed for free delivery; 0 once it is free; null if it never is. */
	untilFreeDeliveryOre: number | null;
};

export function lineTotal(line: Line): number {
	assertOre(line.unitPriceOre, 'unit price');
	assertCount(line.quantity, 'quantity');
	const total = line.unitPriceOre * line.quantity;
	assertOre(total, 'line total');
	return total;
}

export function totals(input: {
	lines: readonly Line[];
	promoPercent?: number;
	delivery: DeliveryCharge;
}): Totals {
	const { lines, promoPercent = 0, delivery } = input;
	if (!Number.isInteger(promoPercent) || promoPercent < 0 || promoPercent > 100)
		throw new RangeError(`promo percent must be a whole number from 0 to 100, not ${promoPercent}`);

	const subtotalOre = lines.reduce((sum, line) => sum + lineTotal(line), 0);
	const discountOre = divide(subtotalOre * promoPercent, 100, 'half-up');

	let deliveryOre: number;
	let untilFreeDeliveryOre: number | null = null;
	if ('savedFeeOre' in delivery) {
		assertOre(delivery.savedFeeOre, 'saved delivery fee');
		deliveryOre = delivery.savedFeeOre;
	} else {
		assertOre(delivery.feeOre, 'delivery fee');
		const { freeFromOre } = delivery;
		if (freeFromOre !== null) {
			assertOre(freeFromOre, 'free delivery limit');
			untilFreeDeliveryOre = Math.max(0, freeFromOre - subtotalOre);
		}
		// An empty cart has no delivery fee. The limit is compared with the amount before the discount.
		const free = subtotalOre === 0 || (freeFromOre !== null && subtotalOre >= freeFromOre);
		deliveryOre = free ? 0 : delivery.feeOre;
	}

	return {
		subtotalOre,
		discountOre,
		deliveryOre,
		totalOre: subtotalOre - discountOre + deliveryOre,
		untilFreeDeliveryOre
	};
}
