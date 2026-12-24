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

export type Problem = 'empty' | 'invalid' | 'weak' | 'too-long' | 'mismatch' | 'unaccepted';

export type Field = 'email' | 'password' | 'confirmPassword' | 'terms';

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
