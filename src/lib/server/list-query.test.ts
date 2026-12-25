import { describe, expect, it } from 'vitest';
import { listSearch, type ListOptions } from '#lib/domain/product-list.ts';
import { parseListQuery } from './list-query.ts';

const options: ListOptions = { types: ['Fruit', 'Vegetables'], maxLimit: 100 };
const parse = (search: string, without = {}) =>
	parseListQuery(new URLSearchParams(search), options, without);
const nothing = {
	types: [],
	organic: false,
	swedish: false,
	offer: false,
	max: null,
	sort: 'popular',
	show: 24
};

describe('parseListQuery', () => {
	it('ignores wrong and unknown values', () => {
		for (const search of [
			'type=Cars&organic=yes&swedish=0&offer=true&max=-5&sort=rating&show=x',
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

	it('reads what listSearch writes', () => {
		const search = '?type=Fruit&organic=1&swedish=1&offer=1&max=50&sort=price&show=48';
		expect(listSearch(parse(search))).toBe(search);
		expect(listSearch(parse('sort=popular&max=100'))).toBe('');
	});
});

describe('parseListQuery in a search', () => {
	const search = (address: string, q: string) =>
		parseListQuery(new URLSearchParams(address), options, {}, q);

	it('sorts by best match unless told otherwise, and keeps the text', () => {
		expect(search('', 'ap')).toEqual({ ...nothing, q: 'ap', sort: 'match' });
		expect(search('sort=name', 'ap').sort).toBe('name');
		expect(listSearch(search('', 'ap'))).toBe('?q=ap');
		expect(listSearch(search('sort=name', ''))).toBe('?q=&sort=name');
	});

	it('knows no best match outside a search', () => {
		expect(parse('sort=match').sort).toBe('popular');
	});
});
