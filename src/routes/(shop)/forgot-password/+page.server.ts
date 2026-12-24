import { fail, redirect } from '@sveltejs/kit';
import { emailProblem } from '#lib/domain/account.ts';
import { emailForm, normalizedEmail } from '#lib/server/account-input.ts';
import { requestReset } from '#lib/server/modules/accounts/index.ts';
import { rememberSentTo, sentTo } from '#lib/server/sent-to.ts';
import { minutesUntil, visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * The form, or "check your email" right after it was sent. Also for someone signed in, who may
 * have forgotten the password that the profile asks for.
 */
export const load: PageServerLoad = ({ url, cookies }) => {
	const email = url.searchParams.has('sent') ? sentTo(cookies) : null;
	return { authPage: 'forgot-password' as const, sentTo: email };
};

export const actions: Actions = {
	default: async (event) => {
		const input = emailForm.parse(Object.fromEntries(await event.request.formData()));
		const email = normalizedEmail(input.email);
		if (email === null) {
			const problem = emailProblem(input.email) ?? 'invalid';
			return fail(400, { email: input.email, problems: { email: problem } });
		}
		const visit = visitOf(event);
		const result = await requestReset(visit, email);
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { email: input.email, problem: result.status, minutes });
		}
		const again = event.url.searchParams.has('sent') && sentTo(event.cookies) === email;
		rememberSentTo(event.cookies, event.url, email, '/forgot-password');
		if (!again) redirect(303, '/forgot-password?sent');
		return { resent: true };
	}
};
