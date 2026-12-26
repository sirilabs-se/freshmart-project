import { describe, expect, it } from 'vitest';
import { codeStatus, promoDays, readPromo, type PromoValues } from './promo-form.ts';

const values = (more: Partial<PromoValues> = {}): PromoValues => ({
	code: ' sommar-10 ',
	percent: '10',
	firstDay: '2026-03-28',
	lastDay: '2026-03-29',
	firstOrderOnly: false,
	isActive: true,
	...more
});

describe('readPromo', () => {
	it('writes the code in upper case, and runs from 00:00 to the end of the last day', () => {
		const { fields, problems } = readPromo(values());
		expect(problems).toEqual({});
		expect(fields.code).toBe('SOMMAR-10');
		// The clocks go forward on 29 March: the two days are 47 hours.
		expect(fields.startsAt?.toISOString()).toBe('2026-03-27T23:00:00.000Z');
		expect(fields.endsAt?.toISOString()).toBe('2026-03-29T22:00:00.000Z');
		expect(promoDays(fields.startsAt, fields.endsAt)).toEqual({
			firstDay: '2026-03-28',
			lastDay: '2026-03-29'
		});
		expect(codeStatus(fields, new Date('2026-03-27T22:59:59Z'))).toBe('planned');
		expect(codeStatus(fields, new Date('2026-03-29T21:59:59Z'))).toBe('works');
		expect(codeStatus(fields, new Date('2026-03-29T22:00:00Z'))).toBe('expired');
		expect(codeStatus({ ...fields, isActive: false }, new Date())).toBe('off');
	});

	it('has no limit without days, and names every fault', () => {
		expect(readPromo(values({ firstDay: '', lastDay: '' })).fields).toMatchObject({
			startsAt: null,
			endsAt: null
		});
		const bad = values({ code: 'a', percent: '101', firstDay: '2026-02-30', lastDay: 'x' });
		expect(readPromo(bad).problems).toEqual({
			code: 'code',
			percent: 'percent',
			firstDay: 'date',
			lastDay: 'date'
		});
		expect(readPromo(values({ lastDay: '2026-03-27' })).problems).toEqual({
			lastDay: 'date-order'
		});
	});
});

describe('the year', () => {
	it('is one of this century', () => {
		const typed = {
			code: 'ABC',
			percent: '10',
			firstDay: '0001-01-01',
			lastDay: '3000-01-01',
			firstOrderOnly: false,
			isActive: true
		};
		expect(readPromo(typed).problems).toEqual({ firstDay: 'date', lastDay: 'date' });
	});
});
