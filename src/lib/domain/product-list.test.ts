import { describe, expect, it } from 'vitest';
import {
	filterAndSort,
	listOptions,
	listSearch,
	type ListedProduct,
	type ListQuery
} from './product-list.ts';

const product = (name: string, more: Partial<ListedProduct> = {}): ListedProduct => ({
	name,
	type: 'Fruit',
	isOrganic: false,
	originCountry: 'ES',
	priceOre: 2000,
	offer: null,
	popularity: 0,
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
const nothing: ListQuery = {
	types: [],
	organic: false,
	swedish: false,
	offer: false,
	max: null,
	sort: 'popular',
	show: 24
};

const options = listOptions(products, 'sv');
const names = (query: Partial<ListQuery>, locale = 'sv') =>
	filterAndSort(products, { ...nothing, ...query }, locale).map((p) => p.name);

describe('the filters', () => {
	it('are the types there are and a price rounded up to ten kronor', () => {
		expect(options).toEqual({ types: ['Fruit', 'Vegetables'], maxLimit: 100 });
		expect(listOptions([], 'sv')).toEqual({ types: [], maxLimit: 10 });
	});

	it('each leave out what does not match', () => {
		expect(names({ types: ['Vegetables'] })).toEqual(['Zucchini', 'Ärtor']);
		expect(names({ types: ['Vegetables', 'Fruit'] })).toHaveLength(5);
		expect(names({ organic: true })).toEqual(['Banan', 'Ärtor']);
		expect(names({ swedish: true })).toEqual(['Banan', 'Ål']);
		expect(names({ offer: true })).toEqual(['Banan', 'Öl']);
		expect(names({ max: 15 })).toEqual(['Zucchini', 'Öl']);
	});

	it('work together', () => {
		expect(names({ types: ['Fruit'], organic: true, swedish: true, offer: true, max: 20 })).toEqual(
			['Banan']
		);
		expect(names({ types: ['Vegetables'], swedish: true })).toEqual([]);
	});
});

describe('the sorting', () => {
	it('puts the most popular first, and those alike by name', () => {
		const list = [
			product('Citron'),
			product('Äpple', { popularity: 7 }),
			product('Banan', { popularity: 7 }),
			product('Dill', { popularity: 9 })
		];
		expect(filterAndSort(list, nothing, 'sv').map((p) => p.name)).toEqual([
			'Dill',
			'Banan',
			'Äpple',
			'Citron'
		]);
	});

	it('puts Å, Ä and Ö last in Swedish, in that order', () => {
		expect(names({})).toEqual(['Banan', 'Zucchini', 'Ål', 'Äpple', 'Ärtor', 'Öl']);
		expect(names({}, 'en')).toEqual(['Ål', 'Äpple', 'Ärtor', 'Banan', 'Öl', 'Zucchini']);
	});

	it('goes by the price paid now, then by name', () => {
		expect(names({ sort: 'price' })).toEqual(['Zucchini', 'Öl', 'Banan', 'Ärtor', 'Äpple', 'Ål']);
		expect(names({ sort: 'price-desc' })).toEqual([
			'Ål',
			'Äpple',
			'Banan',
			'Ärtor',
			'Öl',
			'Zucchini'
		]);
	});
});

describe('best match', () => {
	it('puts names with a word that starts with the text first, each by name', () => {
		const list = ['Sparrissoppa', 'Grön sparris', 'Rödsparris', 'Äpplen'].map((name) => ({
			...products[0],
			name
		}));
		const found = filterAndSort(list, { ...nothing, q: 'spar', sort: 'match' }, 'sv');
		expect(found.map((p) => p.name)).toEqual([
			'Grön sparris',
			'Sparrissoppa',
			'Rödsparris',
			'Äpplen'
		]);
	});
});

describe('the address', () => {
	it('is written without the defaults', () => {
		expect(listSearch(nothing)).toBe('');
		expect(
			listSearch({
				types: ['Fruit'],
				organic: true,
				swedish: true,
				offer: true,
				max: 50,
				sort: 'price',
				show: 48
			})
		).toBe('?type=Fruit&organic=1&swedish=1&offer=1&max=50&sort=price&show=48');
	});
});
