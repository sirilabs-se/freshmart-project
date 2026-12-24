import { describe, expect, it } from 'vitest';
import { normalizedCode, promoProblem, type PromoRules } from './promo.ts';

describe('what is typed as a code', () => {
	it.each([
		[' firsttime20 ', 'FIRSTTIME20'],
		['sommar-15', 'SOMMAR-15'],
		['vår', 'VÅR'],
		['va\u030ar', 'VÅR']
	])('reads %j as %s', (typed, code) => {
		expect(normalizedCode(typed)).toBe(code);
	});

	it.each([
		'',
		'ab',
		'a'.repeat(31),
		'x'.repeat(100_000),
		'A B',
		'A\u0000B',
		'ABC\nD',
		'КОД20',
		'コード',
		'ＡＢＣ',
		'É20',
		"A'); --",
		'ABC_1'
	])('refuses %j', (typed) => {
		expect(normalizedCode(typed)).toBeNull();
	});
});

describe('a code', () => {
	const starts = new Date('2026-03-01T00:00:00Z');
	const ends = new Date('2026-04-01T00:00:00Z');
	const code: PromoRules = {
		startsAt: starts,
		endsAt: ends,
		isActive: true,
		firstOrderOnly: false
	};
	const at = (moment: Date, over = 0) => new Date(moment.getTime() + over);

	it('works from its first moment until just before its last', () => {
		expect(promoProblem(code, at(starts, -1), false)).toBe('unknown');
		expect(promoProblem(code, starts, false)).toBeNull();
		expect(promoProblem(code, at(ends, -1), false)).toBeNull();
		expect(promoProblem(code, ends, false)).toBe('expired');
	});

	it('without dates works always', () => {
		const always = { ...code, startsAt: null, endsAt: null };
		expect(promoProblem(always, new Date(0), false)).toBeNull();
	});

	it('gives the first reason that holds', () => {
		const first = { ...code, firstOrderOnly: true };
		expect(promoProblem(null, starts, false)).toBe('unknown');
		expect(promoProblem({ ...first, isActive: false }, ends, false)).toBe('unknown');
		expect(promoProblem(first, ends, false)).toBe('expired');
		expect(promoProblem(first, starts, false)).toBe('sign-in');
		expect(promoProblem(first, starts, true)).toBeNull();
	});
});
