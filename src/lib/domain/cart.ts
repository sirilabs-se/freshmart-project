// The limits of a cart, and what it adds up to (docs/data-model.md, Cart and orders).
import { lineTotal, totals, type DeliveryCharge } from './totals.ts';

export const maxQuantity = 99;
export const maxLines = 100;

const day = 24 * 60 * 60_000;
/** A guest's cart, and its cookie, last this long after the last change. */
export const guestCartLifeMs = 30 * day;
/** A signed-in customer's cart is kept this long after the last change. */
export const accountCartLifeMonths = 12;

export type CartLineInput = {
	quantity: number;
	/** Null: the product cannot be bought now. */
	unitPriceOre: number | null;
};

/** The sums of a cart. Lines that cannot be bought are not counted, and block the checkout. */
export function cartSums(
	lines: readonly CartLineInput[],
	delivery: DeliveryCharge,
	promoPercent = 0
) {
	const counted = lines.flatMap(({ quantity, unitPriceOre }) =>
		unitPriceOre === null ? [] : [{ quantity, unitPriceOre }]
	);
	const { subtotalOre, discountOre, deliveryOre, totalOre, untilFreeDeliveryOre } = totals({
		lines: counted,
		delivery,
		promoPercent
	});
	return {
		lineTotalsOre: lines.map(({ quantity, unitPriceOre }) =>
			unitPriceOre === null ? null : lineTotal({ quantity, unitPriceOre })
		),
		count: counted.reduce((sum, line) => sum + line.quantity, 0),
		subtotalOre,
		discountOre,
		deliveryOre,
		totalOre,
		untilFreeDeliveryOre,
		blocked: counted.length < lines.length
	};
}
