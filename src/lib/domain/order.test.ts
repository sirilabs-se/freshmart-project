import { describe, expect, it } from 'vitest';
import { normalizedNote, orderProblems, type OrderInput } from './order.ts';

const good: OrderInput = {
	name: 'Test Testsson',
	email: 'test@example.com',
	phone: '070-174 06 05',
	street: 'Testgatan 1',
	details: '',
	postcode: '123 45',
	city: 'Stad',
	note: ''
};

describe('what is typed at the checkout', () => {
	it('is accepted with and without the optional fields', () => {
		expect(orderProblems(good)).toEqual({});
		expect(orderProblems({ ...good, details: 'Code 12', note: 'Ring.\r\nTwice.' })).toEqual({});
	});

	it('names every field that is empty, but not the optional ones', () => {
		const empty = Object.fromEntries(Object.keys(good).map((key) => [key, '  '])) as OrderInput;
		expect(orderProblems(empty)).toEqual({
			name: 'empty',
			email: 'empty',
			phone: 'empty',
			street: 'empty',
			postcode: 'empty',
			city: 'empty'
		});
	});

	it.each([
		['name', 'a'.repeat(162), 'too-long'],
		['name', 'A\nB', 'invalid'],
		['email', 'a@b', 'invalid'],
		['phone', '12345', 'invalid'],
		['street', 'a\u202eb', 'invalid'],
		['details', 'a'.repeat(101), 'too-long'],
		['postcode', '1234', 'invalid'],
		['city', 'a'.repeat(51), 'too-long'],
		['note', 'a'.repeat(501), 'too-long'],
		['note', 'a\u0000b', 'invalid']
	])('refuses %s %#', (field, value, problem) => {
		expect(orderProblems({ ...good, [field]: value })).toEqual({ [field]: problem });
	});

	it('counts a line break of a note as one character', () => {
		const note = `${'a'.repeat(249)}\r\n${'b'.repeat(250)}`;
		expect(orderProblems({ ...good, note })).toEqual({});
		expect(normalizedNote(' a\rb ')).toBe('a\nb');
	});
});
