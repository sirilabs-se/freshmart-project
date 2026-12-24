import { describe, expect, it } from 'vitest';
import { formatComparison, formatCountry, formatSize } from './format-product.ts';

const s = '\u00a0';

describe('formatSize', () => {
	it('writes litres and kilos from 1000 up, in both languages', () => {
		expect(formatSize(1500, 'ml', 'sv')).toBe(`1,5${s}l`);
		expect(formatSize(1500, 'ml', 'en')).toBe(`1.5${s}l`);
		expect(formatSize(330, 'ml', 'sv')).toBe(`330${s}ml`);
		expect(formatSize(1000, 'g', 'en')).toBe(`1${s}kg`);
		expect(formatSize(250, 'g', 'en')).toBe(`250${s}g`);
	});

	it('counts pieces', () => {
		expect(formatSize(12, 'piece', 'sv')).toBe(`12${s}st`);
		expect(formatSize(12, 'piece', 'en')).toBe(`12${s}pieces`);
		expect(formatSize(1, 'piece', 'en')).toBe(`1${s}piece`);
	});
});

describe('formatComparison', () => {
	it('writes the price per kg, litre or piece', () => {
		expect(formatComparison({ amountOre: 3990, per: 'kg' }, 'sv')).toBe(`39,90${s}kr/kg`);
		expect(formatComparison({ amountOre: 3990, per: 'kg' }, 'en')).toBe(`39.90${s}SEK/kg`);
		expect(formatComparison({ amountOre: 500, per: 'piece' }, 'sv')).toBe(`5,00${s}kr/st`);
		expect(formatComparison({ amountOre: 500, per: 'piece' }, 'en')).toBe(`5.00${s}SEK/piece`);
	});
});

describe('formatCountry', () => {
	it('names the country in the language', () => {
		expect(formatCountry('SE', 'sv')).toBe('Sverige');
		expect(formatCountry('SE', 'en')).toBe('Sweden');
		expect(formatCountry('ES', 'sv')).toBe('Spanien');
	});
});
