import { describe, expect, it } from 'vitest';
import { formatDateTime, formatTime } from './format-date.ts';

describe('dates and times', () => {
	it('are in Stockholm time, winter and summer', () => {
		expect(formatTime(new Date('2026-01-01T12:00:00Z'), 'sv')).toBe('13:00');
		expect(formatTime(new Date('2026-07-01T12:00:00Z'), 'en')).toBe('14:00');
		expect(formatDateTime(new Date('2026-12-31T23:30:00Z'), 'en')).toContain('1 January 2027');
		expect(formatDateTime(new Date('2026-12-31T23:30:00Z'), 'sv')).toContain('1 januari 2027');
	});
});
