// Staff lower quantities while packing (docs/data-model.md, Calculations). The order keeps its
// saved prices, percentage and delivery fee, so its total never goes up.
import { totals } from './totals.ts';
import { vatLines } from './vat.ts';

type Item = { productId: string; quantity: number };

export type Lowered = { productId: string; from: number; to: number };

/**
 * What the wanted quantities lower. A product that is left out keeps its quantity. `invalid`: a
 * quantity is raised, below zero or not whole, or a product is not in the order or is there twice.
 */
export function lowering(
	items: readonly Item[],
	wanted: readonly Item[]
): { changes: Lowered[] } | { problem: 'invalid' | 'nothing-left' } {
	const current = new Map(items.map((item) => [item.productId, item.quantity]));
	const changes: Lowered[] = [];
	const seen = new Set<string>();
	for (const { productId, quantity } of wanted) {
		const from = current.get(productId);
		if (from === undefined || seen.has(productId)) return { problem: 'invalid' };
		if (!Number.isInteger(quantity) || quantity < 0 || quantity > from)
			return { problem: 'invalid' };
		seen.add(productId);
		if (quantity < from) changes.push({ productId, from, to: quantity });
	}
	const to = new Map(changes.map((change) => [change.productId, change.to]));
	if (changes.length && items.every((item) => (to.get(item.productId) ?? item.quantity) === 0))
		return { problem: 'nothing-left' };
	return { changes };
}

/** The sums and VAT lines of an order with these quantities. */
export function reducedOrder(input: {
	items: readonly { unitPriceOre: number; quantity: number; vatPercent: number }[];
	promoPercent: number | null;
	savedFeeOre: number;
	deliveryVatPercent: number;
}) {
	const { savedFeeOre, deliveryVatPercent } = input;
	// A missing product leaves no VAT line behind.
	const items = input.items.filter((item) => item.quantity > 0);
	const { subtotalOre, discountOre, totalOre } = totals({
		lines: items,
		promoPercent: input.promoPercent ?? 0,
		delivery: { savedFeeOre }
	});
	return {
		subtotalOre,
		discountOre,
		totalOre,
		vatLines: vatLines({
			lines: items.map((item) => ({
				amountOre: item.unitPriceOre * item.quantity,
				vatPercent: item.vatPercent
			})),
			discountOre,
			deliveryOre: savedFeeOre,
			deliveryVatPercent
		})
	};
}
