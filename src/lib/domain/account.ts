// The rules for accounts and their forms (docs/design/assets/validation.js). The browser and the
// server check with the same functions.

export type Role = 'customer' | 'staff' | 'owner';

export const maxPasswordLength = 128;
const maxEmailLength = 254;

export const passwordRules = [
	{ id: 'length', test: (value: string) => value.length >= 8 },
	{ id: 'uppercase', test: (value: string) => /\p{Lu}/u.test(value) },
	{ id: 'number', test: (value: string) => /\d/.test(value) },
	{ id: 'special', test: (value: string) => /[^\p{L}\d\s]/u.test(value) }
] as const;

export type PasswordRule = (typeof passwordRules)[number]['id'];

/** From 0 to 4: one point for each rule that is met. */
export const passwordStrength = (value: string) =>
	passwordRules.filter((rule) => rule.test(value)).length;

export type Problem =
	'empty' | 'invalid' | 'weak' | 'too-long' | 'mismatch' | 'unaccepted' | 'wrong';

export type Field =
	| 'email'
	| 'password'
	| 'confirmPassword'
	| 'terms'
	| 'current'
	| 'deletePassword'
	| 'firstName'
	| 'lastName'
	| 'phone'
	| 'label'
	| 'street'
	| 'details'
	| 'postcode'
	| 'city'
	| 'name'
	| 'note';

export type Problems = Partial<Record<Field, Problem>>;

export function emailProblem(email: string): Problem | undefined {
	const value = email.trim();
	if (!value) return 'empty';
	// Checked first: the pattern's time grows with the square of the length.
	if (value.length > maxEmailLength) return 'invalid';
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? undefined : 'invalid';
}

/** A password someone already has: the rules are not applied again. It is never trimmed. */
export function givenPasswordProblem(password: string): Problem | undefined {
	if (!password) return 'empty';
	return password.length > maxPasswordLength ? 'too-long' : undefined;
}

function newPasswordProblem(password: string): Problem | undefined {
	return (
		givenPasswordProblem(password) ??
		(passwordStrength(password) < passwordRules.length ? 'weak' : undefined)
	);
}

/** Only the fields with a problem, in the order of the form. */
function found(problems: Problems): Problems {
	return Object.fromEntries(Object.entries(problems).filter(([, problem]) => problem));
}

export const signInProblems = (input: { email: string; password: string }): Problems =>
	found({ email: emailProblem(input.email), password: givenPasswordProblem(input.password) });

function repeatProblem(password: string, repeated: string): Problem | undefined {
	if (!repeated) return 'empty';
	return repeated === password ? undefined : 'mismatch';
}

/** A password that is being chosen, typed twice. */
export const newPasswordProblems = (input: {
	password: string;
	confirmPassword: string;
}): Problems =>
	found({
		password: newPasswordProblem(input.password),
		confirmPassword: repeatProblem(input.password, input.confirmPassword)
	});

export function registerProblems(input: {
	email: string;
	password: string;
	confirmPassword: string;
	terms: boolean;
}): Problems {
	const { email, password, confirmPassword, terms } = input;
	return found({
		email: emailProblem(email),
		password: newPasswordProblem(password),
		confirmPassword: repeatProblem(password, confirmPassword),
		terms: terms ? undefined : 'unaccepted'
	});
}

export const changePasswordProblems = (input: {
	current: string;
	password: string;
	confirmPassword: string;
}): Problems => ({
	...found({ current: givenPasswordProblem(input.current) }),
	...newPasswordProblems(input)
});

export const deleteAccountProblems = (input: { deletePassword: string }): Problems =>
	found({ deletePassword: givenPasswordProblem(input.deletePassword) });

/** The longest a text of the profile or an address may be. */
export const maxLengths = {
	firstName: 80,
	lastName: 80,
	phone: 20,
	label: 50,
	street: 100,
	details: 100,
	postcode: 6,
	city: 50,
	/** A full name in one field: a first and a last name. */
	name: 161,
	note: 500
} as const;

/**
 * Line breaks and other control characters, and the characters that force the direction of text,
 * which can make an address look different from what it is. PostgreSQL refuses some of the
 * control characters, and none of these belong in a text.
 */
export const control = /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u;
/** Spaces, characters that are not drawn, and the empty Braille pattern. */
const unseen = /^[\s\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]*$/u;

/** True if a text would look empty. */
export const isBlank = (value: string) => unseen.test(value);

/** A text that must be there, unless it is optional. Spaces around it do not count. */
export function textProblem(
	value: string,
	field: keyof typeof maxLengths,
	optional = false
): Problem | undefined {
	const text = value.trim();
	if (control.test(text)) return 'invalid';
	if (isBlank(text)) return optional ? undefined : 'empty';
	return text.length > maxLengths[field] ? 'too-long' : undefined;
}

/**
 * A Swedish phone number as it is stored, `+46…`, or null if it is not one. It may be typed with
 * spaces and dashes, and begin with 0, +46 or 0046.
 */
export function normalizedPhone(phone: string): string | null {
	const text = phone.trim();
	if (!/^\+?[\d\s-]+$/.test(text)) return null;
	const digits = text.replace(/[\s-]/g, '');
	const national = /^(?:\+46|0046|0)([1-9]\d{6,8})$/.exec(digits)?.[1];
	return national ? `+46${national}` : null;
}

export type Details = { firstName: string; lastName: string; phone: string };

export const detailsProblems = (input: Details): Problems =>
	found({
		firstName: textProblem(input.firstName, 'firstName'),
		lastName: textProblem(input.lastName, 'lastName'),
		phone:
			textProblem(input.phone, 'phone') ?? (normalizedPhone(input.phone) ? undefined : 'invalid')
	});

/** True for a number as `normalizedPhone` gives it that is a Swedish mobile: 070, 072, 073, 076, 079. */
export const isSwedishMobile = (phone: string) => /^\+467[02369]\d{7}$/.test(phone);

export const maxAddresses = 20;

/** A postcode as it is stored, five digits, or null if it is not one. */
export function normalizedPostcode(postcode: string): string | null {
	const text = postcode.trim();
	return /^\d{3}\s?\d{2}$/.test(text) ? text.replace(/\s/, '') : null;
}

/** `12345` as `123 45`. */
export const formatPostcode = (postcode: string) => `${postcode.slice(0, 3)} ${postcode.slice(3)}`;

export type AddressInput = {
	label: string;
	street: string;
	details: string;
	postcode: string;
	city: string;
};

export const addressProblems = (input: AddressInput): Problems =>
	found({
		label: textProblem(input.label, 'label'),
		street: textProblem(input.street, 'street'),
		details: textProblem(input.details, 'details', true),
		postcode: !input.postcode.trim()
			? 'empty'
			: normalizedPostcode(input.postcode)
				? undefined
				: 'invalid',
		city: textProblem(input.city, 'city')
	});

/** The parts that say where an address is. */
type Place = { street: string; details: string | null; postcode: string; city: string };

/** A place as it is stored: trimmed, the postcode as five digits, no details as an empty text. */
function placeOf({ street, details, postcode, city }: Place) {
	const floor = details ?? '';
	return JSON.stringify([
		street.trim(),
		isBlank(floor) ? '' : floor.trim(),
		normalizedPostcode(postcode) ?? postcode.trim(),
		city.trim()
	]);
}

/** True if both are the same address, whatever they are called. */
export const sameAddress = (a: Place, b: Place) => placeOf(a) === placeOf(b);
