import { describe, expect, it } from 'vitest';
import { cartSums } from './cart.ts';

const delivery = { feeOre: 4900, freeFromOre: 50000 };

describe('the sums of a cart', () => {
	it('charges delivery just below the limit and not at it', () => {
		expect(cartSums([{ quantity: 1, unitPriceOre: 49999 }], delivery)).toMatchObject({
			deliveryOre: 4900,
			totalOre: 54899,
			untilFreeDeliveryOre: 1
		});
		expect(cartSums([{ quantity: 2, unitPriceOre: 25000 }], delivery)).toMatchObject({
			deliveryOre: 0,
			totalOre: 50000,
			untilFreeDeliveryOre: 0
		});
	});

	it('leaves out what cannot be bought, and says that the checkout is blocked', () => {
		const lines = [
			{ quantity: 2, unitPriceOre: 1000 },
			{ quantity: 5, unitPriceOre: null }
		];
		expect(cartSums(lines, delivery)).toMatchObject({
			lineTotalsOre: [2000, null],
			count: 2,
			subtotalOre: 2000,
			totalOre: 6900,
			blocked: true
		});
		expect(cartSums([lines[0]], delivery).blocked).toBe(false);
	});

	it('charges nothing for an empty cart', () => {
		expect(cartSums([], delivery)).toMatchObject({ count: 0, deliveryOre: 0, totalOre: 0 });
	});
});
