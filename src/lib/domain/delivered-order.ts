// VAT is made final when an order is delivered: the rates of that day, the same total
// (docs/data-model.md, VAT).
import { shopDate } from './prices.ts';
import { vatLines, vatPercentOn, type VatClass, type VatRate } from './vat.ts';

export function finalVat(input: {
	items: readonly { unitPriceOre: number; quantity: number; vatClass: VatClass }[];
	rates: readonly VatRate[];
	deliveredAt: Date;
	discountOre: number;
	deliveryOre: number;
}) {
	const { rates, discountOre, deliveryOre } = input;
	// The day of delivery is the day in Sweden.
	const day = shopDate(Temporal.Instant.fromEpochMilliseconds(input.deliveredAt.getTime()));
	const percents = input.items.map((item) => vatPercentOn(rates, item.vatClass, day));
	return {
		/** One for each item, in their order. */
		percents,
		vatLines: vatLines({
			lines: input.items
				.map((item, index) => ({
					amountOre: item.unitPriceOre * item.quantity,
					vatPercent: percents[index]
				}))
				// A missing product leaves no VAT line behind.
				.filter((line, index) => input.items[index].quantity > 0),
			discountOre,
			deliveryOre,
			deliveryVatPercent: deliveryOre ? vatPercentOn(rates, 'standard', day) : 0
		})
	};
}
