import { describe, expect, it } from 'vitest';
import { orderedAllergens, relatedProducts, shortened } from './product-page.ts';

describe('orderedAllergens', () => {
	it('always gives the same order, and keeps an empty list and nothing stated apart', () => {
		expect(orderedAllergens(['milk', 'gluten', 'eggs'])).toEqual(['gluten', 'eggs', 'milk']);
		expect(orderedAllergens([])).toEqual([]);
		expect(orderedAllergens(null)).toBeNull();
	});
});

describe('relatedProducts', () => {
	const product = (name: string, isAvailable = true) => ({ id: name, name, isAvailable });

	it('gives 4 others, the available first, by name in the language', () => {
		const all = ['Öl', 'Ärtor', 'Banan', 'Citron', 'Druva', 'Apelsin'].map((n) => product(n));
		const found = relatedProducts([...all, product('Aaa', false)], 'Banan', 'sv');
		expect(found.map((p) => p.name)).toEqual(['Apelsin', 'Citron', 'Druva', 'Ärtor']);
		expect(
			relatedProducts([product('Aaa', false), product('Bbb')], 'x', 'sv').map((p) => p.name)
		).toEqual(['Bbb', 'Aaa']);
	});
});

describe('shortened', () => {
	it('keeps a short text, on one line', () => {
		expect(shortened(' Sweet\n\nand  crisp. ')).toBe('Sweet and crisp.');
	});

	it('cuts a long text between words', () => {
		expect(shortened('one two, three four', 12)).toBe('one two…');
		expect(shortened('one two three', 8)).toBe('one two…');
		expect(shortened('a'.repeat(20), 10)).toBe(`${'a'.repeat(9)}…`);
	});
});
