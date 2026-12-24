// VAT (docs/data-model.md, Calculations). Prices include VAT.
import { assertCount, assertOre, divide } from './money.ts';

export type VatClass = 'food' | 'standard';

/** A row of `vat_rates`: from one day to another, both included; an empty end means no end yet. */
export type VatRate = {
	vatClass: VatClass;
	percent: number;
	validFrom: Temporal.PlainDate;
	validTo: Temporal.PlainDate | null;
};

/** The percentage for a class on a day, normally the day of delivery. A day without a rate is an error. */
export function vatPercentOn(
	rates: readonly VatRate[],
	vatClass: VatClass,
	day: Temporal.PlainDate
): number {
	const found = rates.filter(
		(rate) =>
			rate.vatClass === vatClass &&
			Temporal.PlainDate.compare(rate.validFrom, day) <= 0 &&
			(!rate.validTo || Temporal.PlainDate.compare(day, rate.validTo) <= 0)
	);
	if (found.length !== 1)
		throw new RangeError(`${found.length} VAT rates for ${vatClass} on ${day.toString()}, not 1`);
	return found[0].percent;
}

/** One line on the receipt: what was paid at a percentage, VAT included, and the VAT in it. */
export type VatLine = { percent: number; amountOre: number; vatOre: number };

/**
 * Splits the discount over the percentages in proportion to their amounts: each share rounded
 * down, and what is left to the largest amount (the higher percentage if two are equal). Then
 * adds the delivery fee at its own percentage, and works out the VAT of each line.
 */
export function vatLines(input: {
	lines: readonly { amountOre: number; vatPercent: number }[];
	discountOre: number;
	deliveryOre: number;
	deliveryVatPercent: number;
}): VatLine[] {
	const { lines, discountOre, deliveryOre, deliveryVatPercent } = input;
	assertOre(discountOre, 'discount');
	assertOre(deliveryOre, 'delivery');

	const byPercent = new Map<number, number>();
	for (const line of lines) {
		assertOre(line.amountOre, 'line amount');
		assertCount(line.vatPercent, 'VAT percent');
		byPercent.set(line.vatPercent, (byPercent.get(line.vatPercent) ?? 0) + line.amountOre);
	}
	const subtotal = [...byPercent.values()].reduce((sum, amount) => sum + amount, 0);
	if (discountOre > subtotal)
		throw new RangeError('the discount must not be more than the subtotal');

	const groups = [...byPercent].map(([percent, amountOre]) => ({
		percent,
		amountOre,
		share: subtotal === 0 ? 0 : divide(discountOre * amountOre, subtotal, 'down')
	}));
	const left = discountOre - groups.reduce((sum, group) => sum + group.share, 0);
	if (left > 0) {
		const largest = groups.reduce((a, b) =>
			b.amountOre > a.amountOre || (b.amountOre === a.amountOre && b.percent > a.percent) ? b : a
		);
		largest.share += left;
	}

	const amounts = new Map(groups.map((group) => [group.percent, group.amountOre - group.share]));
	if (deliveryOre > 0) {
		assertCount(deliveryVatPercent, 'delivery VAT percent');
		amounts.set(deliveryVatPercent, (amounts.get(deliveryVatPercent) ?? 0) + deliveryOre);
	}

	return [...amounts]
		.sort(([a], [b]) => a - b)
		.map(([percent, amountOre]) => {
			assertOre(amountOre, `amount at ${percent}%`);
			return { percent, amountOre, vatOre: divide(amountOre * percent, 100 + percent, 'half-up') };
		});
}
