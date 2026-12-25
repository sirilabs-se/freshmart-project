import { describe, expect, it } from 'vitest';
import { amountToCollect } from './cash.ts';
import { roundingOf, sellerOf } from './receipt.ts';

describe('sellerOf', () => {
	const details = {
		legalName: 'Shop AB',
		orgNumber: '556000-0000',
		contactAddress: 'Gatan 1',
		contactEmail: 'hello@shop.example',
		contactPhone: ' '
	};

	it('takes the details that are filled in', () => {
		expect(sellerOf('Shop', details)).toEqual({
			legalName: 'Shop AB',
			orgNumber: '556000-0000',
			address: 'Gatan 1',
			email: 'hello@shop.example',
			phone: null
		});
	});

	it("uses the store's name without a legal name, and no number without one", () => {
		expect(sellerOf('Shop', { ...details, legalName: '  ', orgNumber: null })).toMatchObject({
			legalName: 'Shop',
			orgNumber: null
		});
		expect(sellerOf('Shop', null).legalName).toBe('Shop');
	});
});

describe('roundingOf', () => {
	it.each([
		[10049, 'cash', -49],
		[10050, 'cash', 50],
		[10050, 'card', 0]
	] as const)('of %i öre paid by %s is %i', (total, method, rounding) => {
		expect(roundingOf(amountToCollect(method, total), total)).toBe(rounding);
	});
});
