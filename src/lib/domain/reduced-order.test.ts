import { describe, expect, it } from 'vitest';
import { lowering, reducedOrder } from './reduced-order.ts';

/** The same orders every run. */
function random(seed: number) {
	return (below: number) => {
		seed = (seed * 48271) % 2147483647;
		return seed % below;
	};
}

describe('reducedOrder', () => {
	it('never raises the total, keeps the fee, and its VAT lines add up to the total', () => {
		const next = random(7);
		let discounted = 0;
		let free = 0;
		for (let round = 0; round < 5000; round++) {
			const items = Array.from({ length: 1 + next(8) }, () => ({
				unitPriceOre: next(20_000),
				quantity: 1 + next(9),
				vatPercent: [6, 12, 25][next(3)]
			}));
			const rules = {
				promoPercent: next(2) ? 1 + next(100) : null,
				savedFeeOre: next(2) ? 4900 : 0,
				deliveryVatPercent: 25
			};
			if (rules.promoPercent) discounted++;
			if (!rules.savedFeeOre) free++;
			let before = reducedOrder({ items, ...rules });
			// One piece at a time, until nothing is left.
			while (items.some((item) => item.quantity > 0)) {
				const left = items.filter((item) => item.quantity > 0);
				left[next(left.length)].quantity--;
				const after = reducedOrder({ items, ...rules });
				expect(after.totalOre).toBeLessThanOrEqual(before.totalOre);
				expect(after.totalOre).toBe(after.subtotalOre - after.discountOre + rules.savedFeeOre);
				expect(after.vatLines.reduce((sum, line) => sum + line.amountOre, 0)).toBe(after.totalOre);
				before = after;
			}
		}
		expect(discounted).toBeGreaterThan(1000);
		expect(free).toBeGreaterThan(1000);
	});
});

describe('lowering', () => {
	const items = [
		{ productId: 'a', quantity: 3 },
		{ productId: 'b', quantity: 1 }
	];
	const want = (productId: string, quantity: number) => ({ productId, quantity });

	it('gives only what is lowered', () => {
		expect(lowering(items, [want('a', 1), want('b', 1)])).toEqual({
			changes: [{ productId: 'a', from: 3, to: 1 }]
		});
		expect(lowering(items, [])).toEqual({ changes: [] });
	});

	it.each([
		[want('a', 4)],
		[want('a', -1)],
		[want('a', 1.5)],
		[want('a', Number.NaN)],
		[want('c', 0)],
		[want('a', 1), want('a', 2)]
	])('refuses %j', (...wanted) => {
		expect(lowering(items, wanted)).toEqual({ problem: 'invalid' });
	});

	it('refuses an order with nothing left', () => {
		expect(lowering(items, [want('a', 0), want('b', 0)])).toEqual({ problem: 'nothing-left' });
	});
});
