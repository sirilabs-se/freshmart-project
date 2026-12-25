import { describe, expect, it } from 'vitest';
import {
	addressProblems,
	changePasswordProblems,
	detailsProblems,
	emailProblem,
	formatPostcode,
	givenPasswordProblem,
	newPasswordProblems,
	normalizedPhone,
	normalizedPostcode,
	passwordStrength,
	registerProblems,
	sameAddress,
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

describe('phone numbers', () => {
	it.each([
		['070 174 06 05', '+46701740605'],
		['070-174 06 05', '+46701740605'],
		['+46 70 174 06 05', '+46701740605'],
		['0046701740605', '+46701740605'],
		['08-465 004 00', '+46846500400']
	])('stores %s as %s', (typed, stored) => {
		expect(normalizedPhone(typed)).toBe(stored);
	});

	it.each(['123', '701740605', '+47 912 34 567', '070 abc 06 05', '00 46', '+46 070 174 06 05'])(
		'refuses %s',
		(typed) => {
			expect(normalizedPhone(typed)).toBeNull();
		}
	);
});

describe('postcodes', () => {
	it('are stored as five digits and shown with a space', () => {
		expect(normalizedPostcode(' 123 45 ')).toBe('12345');
		expect(formatPostcode('12345')).toBe('123 45');
		for (const wrong of ['1234', '123456', '12 345', 'abcde']) {
			expect(normalizedPostcode(wrong)).toBeNull();
		}
	});
});

describe('the profile and address forms', () => {
	it('name each field with a problem', () => {
		expect(detailsProblems({ firstName: ' ', lastName: 'x'.repeat(81), phone: '12' })).toEqual({
			firstName: 'empty',
			lastName: 'too-long',
			phone: 'invalid'
		});
		expect(
			addressProblems({ label: '', street: '', details: '', postcode: '1', city: '' })
		).toEqual({
			label: 'empty',
			street: 'empty',
			postcode: 'invalid',
			city: 'empty'
		});
		expect(changePasswordProblems({ current: '', password: 'short', confirmPassword: '' })).toEqual(
			{ current: 'empty', password: 'weak', confirmPassword: 'empty' }
		);
	});
});

describe('the texts of the profile and addresses', () => {
	const details = { firstName: 'Anna', lastName: 'Exempel', phone: '0701740605' };
	const address = {
		label: 'Home',
		street: 'Street 1',
		details: '',
		postcode: '12345',
		city: 'Town'
	};

	it.each([
		'A\u0000',
		'A\r\nBcc: x',
		'A\tB',
		'A\u007f',
		'A\u2028B',
		'A\u202a',
		'A\u202eB',
		'A\u2066B',
		'\u2069A'
	])('refuses the control characters in %j', (text) => {
		expect(detailsProblems({ ...details, firstName: text, lastName: text })).toEqual({
			firstName: 'invalid',
			lastName: 'invalid'
		});
		expect(
			addressProblems({ ...address, label: text, street: text, details: text, city: text })
		).toEqual({ label: 'invalid', street: 'invalid', details: 'invalid', city: 'invalid' });
	});

	it.each(['\u200b', '\u200b \u2060', '\u3164', '\u2800', '\u00ad'])(
		'counts %j as empty',
		(text) => {
			expect(detailsProblems({ ...details, firstName: text })).toEqual({ firstName: 'empty' });
			expect(addressProblems({ ...address, street: text, details: text })).toEqual({
				street: 'empty'
			});
		}
	);

	it('keeps a text that has something to show', () => {
		expect(detailsProblems({ ...details, firstName: ' Åsa-Maria\u200d ' })).toEqual({});
	});
});

describe('sameAddress', () => {
	const stored = { street: 'Testgatan 1', details: null, postcode: '12345', city: 'Stad' };

	it('compares as the address is stored', () => {
		const typed = { street: ' Testgatan 1 ', details: '  ', postcode: '123 45', city: 'Stad ' };
		expect(sameAddress(stored, typed)).toBe(true);
	});

	it.each([
		['street', 'Testgatan 2'],
		['details', 'Floor 2'],
		['postcode', '12346'],
		['city', 'Byn']
	])('tells apart another %s', (part, value) => {
		expect(sameAddress(stored, { ...stored, [part]: value })).toBe(false);
	});
});
