import { describe, expect, it } from 'vitest';
import {
	emailProblem,
	givenPasswordProblem,
	passwordStrength,
	registerProblems,
	signInProblems
} from './account.ts';

const good = {
	email: 'anna@example.com',
	password: 'Abcdef1!',
	confirmPassword: 'Abcdef1!',
	terms: true
};

describe('the password rules', () => {
	it.each([
		['', 0],
		['abcdefgh', 1],
		['Abcdefgh', 2],
		['Abcdefg1', 3],
		['Abcdef1!', 4],
		// Letters of any language count; a letter is not a special character.
		['Åbcdef1?', 4],
		['Abcdefå1', 3],
		// A space is not a special character.
		['Abcde f1', 3]
	])('%j meets %i rules', (password, strength) => {
		expect(passwordStrength(password)).toBe(strength);
	});

	it('takes at most 128 characters and never trims', () => {
		const long = `Aa1!${'x'.repeat(124)}`;
		expect(registerProblems({ ...good, password: long, confirmPassword: long })).toEqual({});
		expect(givenPasswordProblem(`${long}x`)).toBe('too-long');
		expect(givenPasswordProblem('   ')).toBeUndefined();
		expect(registerProblems({ ...good, confirmPassword: `${good.password} ` })).toEqual({
			confirmPassword: 'mismatch'
		});
	});
});

describe('the forms', () => {
	it('accepts good input', () => {
		expect(registerProblems(good)).toEqual({});
		expect(signInProblems({ email: ' Anna@Example.com ', password: 'old' })).toEqual({});
	});

	it('names every field with a problem', () => {
		expect(
			registerProblems({ email: 'anna', password: 'abc', confirmPassword: '', terms: false })
		).toEqual({
			email: 'invalid',
			password: 'weak',
			confirmPassword: 'empty',
			terms: 'unaccepted'
		});
		expect(signInProblems({ email: '  ', password: '' })).toEqual({
			email: 'empty',
			password: 'empty'
		});
		expect(emailProblem('a b@example.com')).toBe('invalid');
	});
});
