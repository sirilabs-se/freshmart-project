import { describe, expect, it } from 'vitest';
import { amountToCollect } from './cash.ts';
import { finalVat } from './delivered-order.ts';
import { mapLink } from './map-link.ts';
import { commentProblem } from './order.ts';

const day = (text: string) => Temporal.PlainDate.from(text);
const rates = [
	{
		vatClass: 'food' as const,
		percent: 6,
		validFrom: day('2026-04-01'),
		validTo: day('2027-12-31')
	},
	{ vatClass: 'food' as const, percent: 12, validFrom: day('2028-01-01'), validTo: null },
	{ vatClass: 'standard' as const, percent: 25, validFrom: day('2026-01-01'), validTo: null }
];
const items = [{ unitPriceOre: 2000, quantity: 2, vatClass: 'food' as const }];

describe('finalVat', () => {
	const at = (deliveredAt: string) =>
		finalVat({
			items,
			rates,
			deliveredAt: new Date(deliveredAt),
			discountOre: 0,
			deliveryOre: 4900
		});

	it('takes the rates of the day of delivery in Swedish time', () => {
		expect(at('2027-12-31T22:59:59Z').percents).toEqual([6]);
		expect(at('2027-12-31T23:00:00Z').percents).toEqual([12]);
	});

	it('keeps what was paid, at the new rate', () => {
		const lines = at('2028-01-02T12:00:00Z').vatLines;
		expect(lines.map((line) => [line.percent, line.amountOre])).toEqual([
			[12, 4000],
			[25, 4900]
		]);
	});

	it('leaves no line for a missing product', () => {
		const result = finalVat({
			items: [...items, { unitPriceOre: 500, quantity: 0, vatClass: 'standard' as const }],
			rates,
			deliveredAt: new Date('2027-06-01T12:00:00Z'),
			discountOre: 0,
			deliveryOre: 0
		});
		expect(result.vatLines.map((line) => line.percent)).toEqual([6]);
	});
});

describe('amountToCollect', () => {
	it.each([
		[10049, 10000],
		[10050, 10100]
	])('rounds cash of %i öre, and takes a card exactly', (total, cash) => {
		expect(amountToCollect('cash', total)).toBe(cash);
		expect(amountToCollect('card', total)).toBe(total);
	});
});

describe('the comment of a corrected payment', () => {
	it('is required, and at most 500 characters', () => {
		expect(commentProblem(' \n ')).toBe('empty');
		expect(commentProblem('x'.repeat(500))).toBeUndefined();
		expect(commentProblem('x'.repeat(501))).toBe('too-long');
		expect(commentProblem('Paid by card\nafter all')).toBeUndefined();
	});
});

describe('mapLink', () => {
	it('holds the street, postcode and city only', () => {
		const url = new URL(mapLink({ street: 'Storgatan 1 & 2', postcode: '12345', city: 'Stad' }));
		expect(url.searchParams.get('query')).toBe('Storgatan 1 & 2, 123 45 Stad');
		expect([...url.searchParams.keys()]).toEqual(['api', 'query']);
	});
});
