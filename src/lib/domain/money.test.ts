import { describe, expect, it } from 'vitest';
import { assertOre, divide } from './money.ts';

describe('assertOre', () => {
	it('accepts whole amounts of 0 or more, and nothing else', () => {
		expect(() => assertOre(0)).not.toThrow();
		for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
			expect(() => assertOre(value), String(value)).toThrow(RangeError);
	});
});

describe('divide', () => {
	it('rounds half up, or down', () => {
		expect(divide(249, 100, 'half-up')).toBe(2);
		expect(divide(250, 100, 'half-up')).toBe(3);
		expect(divide(5, 3, 'half-up')).toBe(2);
		expect(divide(299, 100, 'down')).toBe(2);
	});

	it('refuses fractions, negative numbers, division by 0 and numbers too large to be exact', () => {
		expect(() => divide(1.5, 2, 'down')).toThrow(RangeError);
		expect(() => divide(-1, 2, 'down')).toThrow(RangeError);
		expect(() => divide(1, 0, 'down')).toThrow(RangeError);
		expect(() => divide(Number.MAX_SAFE_INTEGER, 2, 'half-up')).toThrow(RangeError);
	});
});
