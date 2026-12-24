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

/** The rule for the outbox too, so an address that passes here can be sent to. */
const address = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** The address as it is stored, or null if it is not one. */
export const normalizedEmail = (email: string) => address.safeParse(email).data ?? null;

/** The problems of the form, with an address the server does not take added. */
export function withEmailCheck(problems: Problems, email: string | null): Problems {
	return email === null && !problems.email ? { email: 'invalid', ...problems } : problems;
}
