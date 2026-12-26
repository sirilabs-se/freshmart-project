import { describe, expect, it } from 'vitest';
import { offerOutlook, startOfShopDay } from './prices.ts';
import {
	amountText,
	missingToPublish,
	parseAmount,
	readPrice,
	readProduct
} from './product-form.ts';
import { isSlug, slugFrom } from './slug.ts';

const day = (text: string) => Temporal.PlainDate.from(text);
const today = day('2026-05-12');
const price = (
	values: Partial<Record<'price' | 'offerPrice' | 'offerFrom' | 'offerTo', string>>
) => ({ price: '', offerPrice: '', offerFrom: '', offerTo: '', ...values });
const offer = (from: string, to: string, priceOre = 1500) => ({
	priceOre: 2000,
	offer: { priceOre, from: day(from), to: day(to) }
});

describe('slugFrom', () => {
	it('writes å, ä and ö without their marks', () => {
		expect(slugFrom('Äpplen från Österlen, 1 kg!')).toBe('applen-fran-osterlen-1-kg');
		expect(slugFrom('  Crème & Å  ')).toBe('creme-a');
	});

	it('makes only addresses that are allowed', () => {
		expect(isSlug(slugFrom(`${'a'.repeat(79)} b`))).toBe(true);
		for (const bad of ['', 'A', 'a--b', '-a', 'ö', 'a'.repeat(81)]) expect(isSlug(bad)).toBe(false);
	});
});

describe('amounts', () => {
	it('reads a comma and a point, and writes a comma', () => {
		for (const text of ['39,90', '39.90', '39,9', ' 39,90 ']) expect(parseAmount(text)).toBe(3990);
		expect(parseAmount('1 000')).toBe(100_000);
		expect(amountText(3905)).toBe('39,05');
	});

	it('refuses everything else', () => {
		for (const text of ['', '0', '-1', '1,234', '1e3', 'abc', '1000000,01', ','])
			expect(parseAmount(text), text).toBeNull();
	});
});

describe('readPrice', () => {
	const none = { setting: null, today };

	it('takes a price and an offer below it', () => {
		const typed = price({
			price: '20',
			offerPrice: '15,00',
			offerFrom: '2026-05-12',
			offerTo: '2026-05-18'
		});
		expect(readPrice(typed, none).problems).toEqual({});
		expect(readPrice(typed, none).setting?.offer?.priceOre).toBe(1500);
	});

	it('refuses an offer that is not below the price, or starts before today', () => {
		const typed = price({
			price: '20',
			offerPrice: '20',
			offerFrom: '2026-05-11',
			offerTo: '2026-05-18'
		});
		expect(readPrice(typed, none).problems).toEqual({
			offerPrice: 'offer-not-below',
			offerFrom: 'offer-starts-before-today'
		});
	});

	it('asks for all of an offer, and for a price once there has been one', () => {
		expect(readPrice(price({ price: '20', offerPrice: '15' }), none).problems).toEqual({
			offerFrom: 'offer-incomplete',
			offerTo: 'offer-incomplete'
		});
		expect(readPrice(price({}), none)).toEqual({ setting: null, problems: {} });
		expect(
			readPrice(price({}), { setting: { priceOre: 2000, offer: null }, today }).problems
		).toEqual({ price: 'required' });
	});

	it('keeps the first day of an offer that runs', () => {
		const current = { setting: offer('2026-05-10', '2026-05-16'), today };
		const typed = (from: string, to: string) =>
			price({ price: '20', offerPrice: '14', offerFrom: from, offerTo: to });
		expect(readPrice(typed('2026-05-10', '2026-05-20'), current).problems).toEqual({});
		expect(readPrice(typed('2026-05-12', '2026-05-20'), current).problems).toEqual({
			offerFrom: 'offer-keeps-first-day'
		});
		expect(readPrice(typed('2026-05-10', '2026-05-11'), current).problems).toEqual({
			offerTo: 'offer-ends-before-today'
		});
	});
});

describe('publishing', () => {
	const food = {
		netQuantity: null,
		netUnit: null,
		vatClass: 'food' as const,
		allergens: null,
		ingredients: null,
		isSingleIngredient: false
	};

	it('lists all that is missing at once', () => {
		expect(missingToPublish(food, { price: false, picture: false })).toEqual([
			'price',
			'quantity',
			'allergens',
			'ingredients',
			'picture'
		]);
		const other = { ...food, vatClass: 'standard' as const };
		expect(missingToPublish(other, { price: true, picture: true })).toEqual(['quantity']);
	});

	it('refuses repeated allergens, and "none" together with some', () => {
		const values = {
			name: 'Oats',
			slug: 'oats',
			categoryId: 'c',
			type: '',
			description: '',
			storage: '',
			ingredients: '',
			allergens: ['gluten', 'gluten'],
			noAllergens: false,
			originCountry: '',
			isOrganic: false,
			isFeatured: false,
			isSingleIngredient: false,
			netQuantity: '',
			netUnit: '',
			vatClass: 'food',
			...price({})
		};
		const current = { setting: null, today };
		expect(readProduct(values, current).problems).toEqual({ allergens: 'allergens' });
		const both = { ...values, allergens: ['milk'], noAllergens: true };
		expect(readProduct(both, current).problems).toEqual({ allergens: 'allergens' });
		const none = { ...values, allergens: [], noAllergens: true };
		expect(readProduct(none, current).fields.allergens).toEqual([]);
	});
});

describe('offerOutlook', () => {
	const now = startOfShopDay(today);
	const since = (priceOre: number) => [
		{ priceOre, validFrom: startOfShopDay(day('2026-05-01')), validTo: null }
	];
	const planned = offer('2026-05-20', '2026-05-26');

	it('tells the price before, or why the offer will not be shown', () => {
		expect(offerOutlook(since(2000), planned, now)).toEqual({ beforeOre: 2000 });
		expect(offerOutlook(since(1400), planned, now)).toEqual({ notShown: 'not-higher' });
		expect(offerOutlook([], offer('2026-05-12', '2026-05-18'), now)).toEqual({
			notShown: 'no-earlier-price'
		});
	});
});

describe('the country of origin', () => {
	it('is a country, not just two letters', () => {
		const current = { setting: null, today: Temporal.PlainDate.from('2026-05-01') };
		const faults = (originCountry: string) =>
			readProduct({ ...emptyValues, originCountry }, current).problems.originCountry;
		const emptyValues = {
			name: 'Oats',
			slug: 'oats',
			categoryId: '',
			type: '',
			description: '',
			storage: '',
			ingredients: '',
			originCountry: '',
			netQuantity: '',
			netUnit: '',
			vatClass: 'food',
			price: '',
			offerPrice: '',
			offerFrom: '',
			offerTo: '',
			allergens: [],
			noAllergens: false,
			isOrganic: false,
			isFeatured: false,
			isSingleIngredient: false
		};
		for (const code of ['SE', 'se', 'XK', '']) expect(faults(code), code).toBeUndefined();
		for (const code of ['ZZ', 'EU', 'QO', 'S']) expect(faults(code), code).toBe('country');
	});
});
