import { describe, expect, it } from 'vitest';
import { cashAmount } from './cash.ts';
import { totals, type Line } from './totals.ts';
import { vatLines, vatPercentOn, type VatClass, type VatRate } from './vat.ts';

const day = (text: string) => Temporal.PlainDate.from(text);
const rate = (vatClass: VatClass, percent: number, from: string, to: string | null): VatRate => ({
	vatClass,
	percent,
	validFrom: day(from),
	validTo: to ? day(to) : null
});
const rates = [
	rate('food', 12, '2026-01-01', '2026-03-31'),
	rate('food', 6, '2026-04-01', '2027-12-31'),
	rate('food', 12, '2028-01-01', null),
	rate('standard', 25, '2026-01-01', null)
];

describe('the VAT rate', () => {
	it('is found from the class and the delivery date, both ends of a period included', () => {
		expect(vatPercentOn(rates, 'food', day('2026-03-31'))).toBe(12);
		expect(vatPercentOn(rates, 'food', day('2026-04-01'))).toBe(6);
		expect(vatPercentOn(rates, 'food', day('2027-12-31'))).toBe(6);
		expect(vatPercentOn(rates, 'food', day('2028-01-01'))).toBe(12);
		expect(vatPercentOn(rates, 'standard', day('2040-01-01'))).toBe(25);
	});

	it('is an error, never 0%, for a date without a rate', () => {
		expect(() => vatPercentOn(rates, 'food', day('2025-12-31'))).toThrow('0 VAT rates for food');
		expect(() => vatPercentOn([], 'standard', day('2026-06-01'))).toThrow();
	});
});

describe('an order with food and standard goods, 10% off and delivery', () => {
	const goods: { vatClass: VatClass; unitPriceOre: number; quantity: number }[] = [
		{ vatClass: 'food', unitPriceOre: 10001, quantity: 1 },
		{ vatClass: 'standard', unitPriceOre: 5000, quantity: 1 }
	];
	const sum = totals({
		lines: goods,
		promoPercent: 10,
		delivery: { feeOre: 4900, freeFromOre: 50000 }
	});
	const vatOn = (delivered: string) =>
		vatLines({
			lines: goods.map((g) => ({
				amountOre: g.unitPriceOre * g.quantity,
				vatPercent: vatPercentOn(rates, g.vatClass, day(delivered))
			})),
			discountOre: sum.discountOre,
			deliveryOre: sum.deliveryOre,
			deliveryVatPercent: vatPercentOn(rates, 'standard', day(delivered))
		});

	it('adds up', () => {
		expect(sum).toEqual({
			subtotalOre: 15001,
			discountOre: 1500,
			deliveryOre: 4900,
			totalOre: 18401,
			untilFreeDeliveryOre: 34999
		});
		expect(cashAmount(sum.totalOre)).toEqual({ exactOre: 18401, roundedOre: 18400 });
	});

	it('has VAT at 6% and 25%, with 10.01 of the discount on the food', () => {
		expect(vatOn('2026-12-24')).toEqual([
			{ percent: 6, amountOre: 9000, vatOre: 509 },
			{ percent: 25, amountOre: 9401, vatOre: 1880 }
		]);
	});

	it('changes only the food VAT when delivered on 1 January 2028', () => {
		expect(vatOn('2028-01-01')).toEqual([
			{ percent: 12, amountOre: 9000, vatOre: 964 },
			{ percent: 25, amountOre: 9401, vatOre: 1880 }
		]);
	});
});

describe('a discount split between two equal shares', () => {
	it('gives the leftover öre to the higher percentage', () => {
		const lines = [
			{ amountOre: 100, vatPercent: 25 },
			{ amountOre: 100, vatPercent: 6 }
		];
		for (const order of [lines, lines.toReversed()]) {
			const [low, high] = vatLines({
				lines: order,
				discountOre: 1,
				deliveryOre: 0,
				deliveryVatPercent: 25
			});
			expect([low.amountOre, high.amountOre]).toEqual([100, 99]);
		}
	});
});

describe('delivery', () => {
	const order = (subtotal: number, freeFromOre: number | null, promoPercent = 0) =>
		totals({
			lines: [{ unitPriceOre: subtotal, quantity: 1 }],
			promoPercent,
			delivery: { feeOre: 4900, freeFromOre }
		});

	it('is charged just below the limit and free at it', () => {
		expect(order(49999, 50000)).toMatchObject({ deliveryOre: 4900, untilFreeDeliveryOre: 1 });
		expect(order(50000, 50000)).toMatchObject({ deliveryOre: 0, untilFreeDeliveryOre: 0 });
	});

	it('is judged on the amount before the discount', () => {
		expect(order(50000, 50000, 10)).toMatchObject({ discountOre: 5000, deliveryOre: 0 });
	});

	it('is never free without a limit', () => {
		expect(order(10_000_000, null)).toMatchObject({
			deliveryOre: 4900,
			untilFreeDeliveryOre: null
		});
	});

	it('costs nothing for an empty cart', () => {
		expect(totals({ lines: [], delivery: { feeOre: 4900, freeFromOre: null } })).toMatchObject({
			subtotalOre: 0,
			deliveryOre: 0,
			totalOre: 0
		});
	});

	it('keeps the saved fee when staff remove products', () => {
		const lines = [{ unitPriceOre: 100, quantity: 1 }];
		expect(totals({ lines, delivery: { savedFeeOre: 0 } }).totalOre).toBe(100);
		expect(totals({ lines, delivery: { savedFeeOre: 4900 } }).totalOre).toBe(5000);
	});
});

describe('cash', () => {
	it('is rounded to the nearest krona, with 50 öre up', () => {
		expect(cashAmount(18449).roundedOre).toBe(18400);
		expect(cashAmount(18450).roundedOre).toBe(18500);
		expect(cashAmount(0).roundedOre).toBe(0);
	});
});

describe('refused input', () => {
	const delivery = { savedFeeOre: 0 };
	it.each([
		['a negative price', { unitPriceOre: -1, quantity: 1 }],
		['a fraction of an öre', { unitPriceOre: 0.5, quantity: 2 }],
		['half a product', { unitPriceOre: 100, quantity: 0.5 }]
	])('%s', (_name, line) => {
		expect(() => totals({ lines: [line], delivery })).toThrow(RangeError);
	});

	it('a promo percentage outside 0 to 100', () => {
		for (const promoPercent of [-1, 101, 2.5])
			expect(() => totals({ lines: [], promoPercent, delivery })).toThrow(RangeError);
	});
});

describe('many generated orders', () => {
	// A fixed seed, so a failure can be repeated.
	let seed = 20261224;
	const random = (below: number) => {
		seed = (seed * 48271) % 2147483647;
		return seed % below;
	};

	it('have VAT lines that add up to the total, no negative amount, and a lower total after removing a product', () => {
		for (let n = 0; n < 5000; n++) {
			// Small amounts too, where rounding matters most.
			const lines: (Line & { vatPercent: number })[] = Array.from(
				{ length: 1 + random(8) },
				() => ({
					unitPriceOre: random(n % 2 ? 5 : 20000),
					quantity: 1 + random(5),
					vatPercent: random(2) ? 6 : 25
				})
			);
			const promoPercent = random(101);
			const placed = totals({
				lines,
				promoPercent,
				delivery: { feeOre: random(6000), freeFromOre: random(3) ? random(60000) : null }
			});

			const check = (kept: typeof lines, sum: typeof placed) => {
				const vat = vatLines({
					lines: kept.map((l) => ({
						amountOre: l.unitPriceOre * l.quantity,
						vatPercent: l.vatPercent
					})),
					discountOre: sum.discountOre,
					deliveryOre: sum.deliveryOre,
					deliveryVatPercent: 25
				});
				expect(vat.reduce((total, line) => total + line.amountOre, 0)).toBe(sum.totalOre);
				const amounts = [
					sum.subtotalOre,
					sum.discountOre,
					sum.deliveryOre,
					sum.totalOre,
					...vat.flatMap((line) => [line.amountOre, line.vatOre])
				];
				expect(Math.min(...amounts)).toBeGreaterThanOrEqual(0);
			};
			check(lines, placed);

			// Staff remove one product: the saved delivery fee stays.
			const kept = lines.toSpliced(random(lines.length), 1);
			const after = totals({
				lines: kept,
				promoPercent,
				delivery: { savedFeeOre: placed.deliveryOre }
			});
			expect(after.totalOre).toBeLessThanOrEqual(placed.totalOre);
			check(kept, after);
		}
	});
});
