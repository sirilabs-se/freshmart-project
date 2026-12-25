import { describe, expect, it } from 'vitest';
import { monthsBefore, ordersDeletedBefore } from './retention.ts';

describe('periods by the calendar, in Stockholm', () => {
	it.each([
		// A month before 31 March is the last day of February, at the same time of day there.
		['2027-03-31T10:00:00Z', 1, '2027-02-28T11:00:00.000Z'],
		['2028-03-31T10:00:00Z', 1, '2028-02-29T11:00:00.000Z'],
		// Just after midnight in Stockholm, which is the day before in UTC.
		['2027-06-30T22:30:00Z', 12, '2026-06-30T22:30:00.000Z'],
		['2028-02-29T12:00:00Z', 24, '2026-02-28T12:00:00.000Z']
	])('%s minus %i months', (moment, months, before) => {
		expect(monthsBefore(new Date(moment), months).toISOString()).toBe(before);
	});

	it('keeps an order through the eighth calendar year after the year it ended', () => {
		// The last moment of 2034 in Stockholm, and the first of 2035.
		expect(ordersDeletedBefore(new Date('2034-12-31T22:59:59Z')).toISOString()).toBe(
			'2025-12-31T23:00:00.000Z'
		);
		expect(ordersDeletedBefore(new Date('2034-12-31T23:00:00Z')).toISOString()).toBe(
			'2026-12-31T23:00:00.000Z'
		);
	});
});
