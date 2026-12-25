import { describe, expect, it } from 'vitest';
import { lastDue } from './due.ts';

describe('03:00 in Stockholm', () => {
	it.each([
		['an ordinary night, a second before', '2027-01-15T01:59:59Z', '2027-01-14T02:00:00.000Z'],
		['an ordinary night, on the hour', '2027-01-15T02:00:00Z', '2027-01-15T02:00:00.000Z'],
		// 28 March 2027: 02:00 becomes 03:00.
		['the clocks forward, before', '2027-03-28T00:59:59Z', '2027-03-27T02:00:00.000Z'],
		['the clocks forward, after', '2027-03-28T01:00:00Z', '2027-03-28T01:00:00.000Z'],
		// 31 October 2027: 03:00 becomes 02:00, so 02:00 to 03:00 comes twice.
		['the clocks back, the first 02:30', '2027-10-31T00:30:00Z', '2027-10-30T01:00:00.000Z'],
		['the clocks back, the second 02:30', '2027-10-31T01:30:00Z', '2027-10-30T01:00:00.000Z'],
		['the clocks back, at 03:00', '2027-10-31T02:00:00Z', '2027-10-31T02:00:00.000Z']
	])('%s', (_, now, due) => {
		expect(lastDue(new Date(now)).toISOString()).toBe(due);
	});
});
