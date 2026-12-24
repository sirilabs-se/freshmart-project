import { describe, expect, it } from 'vitest';
import { startsWord } from './search-match.ts';

describe('startsWord', () => {
	it('matches the start of any word, in either case', () => {
		expect(startsWord('Grön Sparris', 'spar')).toBe(true);
		expect(startsWord('Äpplen Aroma', 'äpp')).toBe(true);
		expect(startsWord('Free-range eggs', 'range e')).toBe(true);
		expect(startsWord('Sparris', 'parr')).toBe(false);
		expect(startsWord('Ål', 'al')).toBe(false);
		expect(startsWord('Ål', '')).toBe(false);
	});
});
