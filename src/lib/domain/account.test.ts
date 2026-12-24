import { describe, expect, it } from 'vitest';
import {
	emailProblem,
	givenPasswordProblem,
	newPasswordProblems,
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

describe('a very long address', () => {
	// The pattern takes time that grows with the square of the length, so it must not see it.
	it('is refused at once', () => {
		const started = performance.now();
		expect(emailProblem(`a@${'.'.repeat(100_000)}@`)).toBe('invalid');
		expect(performance.now() - started).toBeLessThan(100);
		expect(emailProblem(`${'a'.repeat(242)}@example.com`)).toBeUndefined();
		expect(emailProblem(`${'a'.repeat(243)}@example.com`)).toBe('invalid');
	});
});

describe('the forms', () => {
	it('accepts good input', () => {
		expect(registerProblems(good)).toEqual({});
		expect(signInProblems({ email: ' Anna@Example.com ', password: 'old' })).toEqual({});
	});

	it('checks a new password as registration does', () => {
		const { password, confirmPassword } = good;
		expect(newPasswordProblems({ password, confirmPassword })).toEqual({});
		expect(newPasswordProblems({ password: 'short', confirmPassword: 'other' })).toEqual({
			password: 'weak',
			confirmPassword: 'mismatch'
		});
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
