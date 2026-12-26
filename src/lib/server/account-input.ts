// The sign-in forms, as the server reads them. A field that is missing counts as empty, and the
// rules in domain/ say what is wrong with it.
import { z } from 'zod';
import type { Problems } from '#lib/domain/account.ts';

const text = z.string().catch('');
const tick = z.string().optional().catch(undefined);

export const signInForm = z.object({ email: text, password: text, remember: tick, next: text });
export const registerForm = z.object({
	email: text,
	password: text,
	confirmPassword: text,
	terms: tick
});
export const confirmForm = z.object({ token: text, password: text });
export const emailForm = z.object({ email: text });
export const resetForm = z.object({ token: text, password: text, confirmPassword: text });

export const acceptInviteForm = z.object({
	token: text,
	firstName: text,
	lastName: text,
	password: text,
	confirmPassword: text
});
export const inviteForm = z.object({ email: text, role: z.enum(['staff', 'owner']) });
export const detailsForm = z.object({ firstName: text, lastName: text, phone: text });
export const passwordForm = z.object({ current: text, password: text, confirmPassword: text });
export const deleteAccountForm = z.object({ deletePassword: text });
export const addressForm = z.object({
	id: text,
	label: text,
	street: text,
	details: text,
	postcode: text,
	city: text
});
export const addressIdForm = z.object({ id: text });
export const cartForm = z.object({
	change: z.enum(['add', 'less', 'remove', 'clear', 'code', 'uncode', 'again']),
	product: text,
	code: text,
	back: text
});
/** "Order again": the order's number, and the products to keep to, separated by commas. */
export const againForm = z.object({ order: text, products: text });
/** The ids of `againForm.products`; null for all of the order. */
export const productIds = (value: string) =>
	value ? value.split(',', 100).flatMap((each) => uuidOrNull(each) ?? []) : null;

/** An id from a form or an address: the database refuses anything that is not one. */
export const uuidOrNull = (value: string) => z.guid().safeParse(value).data ?? null;

/** The rule for the outbox too, so an address that passes here can be sent to. */
const address = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** The address as it is stored, or null if it is not one. */
export const normalizedEmail = (email: string) => address.safeParse(email).data ?? null;

/** The problems of the form, with an address the server does not take added. */
export function withEmailCheck(problems: Problems, email: string | null): Problems {
	return email === null && !problems.email ? { email: 'invalid', ...problems } : problems;
}
