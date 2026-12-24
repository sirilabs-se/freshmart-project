import { describe, expect, it } from 'vitest';
import { cleanSearchText, searchWords } from './search-text.ts';

describe('cleanSearchText', () => {
	it('removes spaces at the ends and control characters', () => {
		expect(cleanSearchText('  grön \t\n sparris  ')).toBe('grön sparris');
		expect(cleanSearchText('ap\u0000ple\u0007')).toBe('apple');
		expect(cleanSearchText('\u0000')).toBe('');
		expect(cleanSearchText('   ')).toBe('');
		expect(cleanSearchText(null)).toBe('');
	});

	it('keeps the first 100 characters, never half of one', () => {
		expect(cleanSearchText('a'.repeat(5000))).toBe('a'.repeat(100));
		expect(cleanSearchText('🍎'.repeat(200))).toBe('🍎'.repeat(100));
	});

	it('reads a letter written as two characters as one', () => {
		expect(cleanSearchText('a\u030a')).toBe('å');
	});

	it('keeps %, _, \\ and markup as they are', () => {
		expect(cleanSearchText('50% _ \\ <b>')).toBe('50% _ \\ <b>');
	});
});

describe('searchWords', () => {
	it('gives at most 8 words', () => {
		expect(searchWords('a b c d e f g h i j')).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
		expect(searchWords('  ')).toEqual([]);
	});
});
