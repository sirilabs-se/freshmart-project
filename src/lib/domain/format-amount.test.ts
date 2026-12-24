import { describe, expect, it } from 'vitest';
import { formatAmount } from './format-amount.ts';

describe('formatAmount', () => {
	it('writes kronor in Swedish and SEK in English', () => {
		expect(formatAmount(3990, 'sv')).toBe('39,90\u00a0kr');
		expect(formatAmount(3990, 'en')).toBe('39.90\u00a0SEK');
	});

	it('drops the decimals of whole kronor only when asked', () => {
		expect(formatAmount(50000, 'sv')).toBe('500,00\u00a0kr');
		expect(formatAmount(50000, 'sv', { trimZeros: true })).toBe('500\u00a0kr');
		expect(formatAmount(50050, 'en', { trimZeros: true })).toBe('500.50\u00a0SEK');
	});

	it('refuses anything but whole öre', () => {
		expect(() => formatAmount(1.5, 'sv')).toThrow(RangeError);
	});
});
