// What a customer types at the checkout. The rules are those of the profile and the addresses.
import {
	addressProblems,
	control,
	emailProblem,
	isBlank,
	maxLengths,
	normalizedPhone,
	textProblem,
	type Problems
} from './account.ts';

export type OrderInput = {
	/** The full name. */
	name: string;
	email: string;
	phone: string;
	street: string;
	/** Floor or door code; may be empty. */
	details: string;
	postcode: string;
	city: string;
	/** To the driver; may be empty. Line breaks are allowed. */
	note: string;
};

/** A note as it is stored: one kind of line break, and nothing around it. */
export const normalizedNote = (note: string) => note.replace(/\r\n?/g, '\n').trim();

function noteProblem(note: string) {
	const text = normalizedNote(note);
	if (control.test(text.replaceAll('\n', ''))) return 'invalid';
	return text.length > maxLengths.note ? 'too-long' : undefined;
}

/** Only the fields with a problem, in the order of the form. */
export function orderProblems(input: OrderInput): Problems {
	const { street, details, postcode, city } = input;
	// An address of an account also has a name of its own, which an order has no use for.
	const address = addressProblems({ label: 'x', street, details, postcode, city });
	const phone =
		textProblem(input.phone, 'phone') ?? (normalizedPhone(input.phone) ? undefined : 'invalid');
	const problems: Problems = {
		name: textProblem(input.name, 'name'),
		email: emailProblem(input.email),
		phone,
		...address,
		note: isBlank(normalizedNote(input.note)) ? undefined : noteProblem(input.note)
	};
	return Object.fromEntries(Object.entries(problems).filter(([, problem]) => problem));
}
