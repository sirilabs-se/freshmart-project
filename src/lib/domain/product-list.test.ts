import { describe, expect, it } from 'vitest';
import {
	filterAndSort,
	listOptions,
	listSearch,
	parseListQuery,
	type ListedProduct
} from './product-list.ts';

const product = (name: string, more: Partial<ListedProduct> = {}): ListedProduct => ({
	name,
	type: 'Fruit',
	isOrganic: false,
	originCountry: 'ES',
	priceOre: 2000,
	offer: null,
	...more
});

const products = [
	product('Äpple', { priceOre: 3000 }),
	product('Zucchini', { type: 'Vegetables', priceOre: 1000 }),
	product('Ärtor', { type: 'Vegetables', isOrganic: true }),
	product('Ål', { type: null, originCountry: 'SE', priceOre: 9950 }),
	product('Öl', { offer: {}, priceOre: 1500 }),
	product('Banan', { isOrganic: true, originCountry: 'SE', offer: {} })
];
const options = listOptions(products, 'sv');
const parse = (search: string, without = {}) =>
	parseListQuery(new URLSearchParams(search), options, without);
const names = (search: string, locale = 'sv') =>
	filterAndSort(products, parse(search), locale).map((p) => p.name);

describe('the filters', () => {
	it('are the types there are and a price rounded up to ten kronor', () => {
		expect(options).toEqual({ types: ['Fruit', 'Vegetables'], maxLimit: 100 });
		expect(listOptions([], 'sv')).toEqual({ types: [], maxLimit: 10 });
	});

	it('each leave out what does not match', () => {
		expect(names('type=Vegetables')).toEqual(['Zucchini', 'Ärtor']);
		expect(names('type=Vegetables&type=Fruit')).toHaveLength(5);
		expect(names('organic=1')).toEqual(['Banan', 'Ärtor']);
		expect(names('swedish=1')).toEqual(['Banan', 'Ål']);
		expect(names('offer=1')).toEqual(['Banan', 'Öl']);
		expect(names('max=15')).toEqual(['Zucchini', 'Öl']);
	});

	it('work together', () => {
		expect(names('type=Fruit&organic=1&swedish=1&offer=1&max=20')).toEqual(['Banan']);
		expect(names('type=Vegetables&swedish=1')).toEqual([]);
	});
});

describe('the sorting', () => {
	it('puts Å, Ä and Ö last in Swedish, in that order', () => {
		expect(names('')).toEqual(['Banan', 'Zucchini', 'Ål', 'Äpple', 'Ärtor', 'Öl']);
		expect(names('', 'en')).toEqual(['Ål', 'Äpple', 'Ärtor', 'Banan', 'Öl', 'Zucchini']);
	});

	it('goes by the price paid now, then by name', () => {
		expect(names('sort=price')).toEqual(['Zucchini', 'Öl', 'Banan', 'Ärtor', 'Äpple', 'Ål']);
		expect(names('sort=price-desc')).toEqual(['Ål', 'Äpple', 'Banan', 'Ärtor', 'Öl', 'Zucchini']);
	});
});

describe('the address', () => {
	const nothing = {
		types: [],
		organic: false,
		swedish: false,
		offer: false,
		max: null,
		sort: 'name',
		show: 24
	};

	it('ignores wrong and unknown values', () => {
		for (const search of [
			'type=Cars&organic=yes&swedish=0&offer=true&max=-5&sort=popular&show=x',
			'max=1e9&show=-48&utm=1&organic=&sort=',
			'max=100&show=1',
			'max=12.5&show=99999999999'
		])
			expect(parse(search), search).toEqual(nothing);
	});

	it('shows products 24 at a time, and not without end', () => {
		expect(parse('show=48').show).toBe(48);
		expect(parse('show=30').show).toBe(48);
		expect(parse('show=9999999').show).toBe(2400);
	});

	it("ignores a collection's own filter", () => {
		expect(parse('organic=1&offer=1', { organic: true, offer: true })).toEqual(nothing);
	});

	it('writes what it read, without the defaults', () => {
		const search = '?type=Fruit&organic=1&swedish=1&offer=1&max=50&sort=price&show=48';
		expect(listSearch(parse(search))).toBe(search);
		expect(listSearch(parse('sort=name&max=100'))).toBe('');
	});
});
