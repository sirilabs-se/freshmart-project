import { fail, redirect } from '@sveltejs/kit';
import { signInProblems } from '#lib/domain/account.ts';
import { normalizedEmail, signInForm, withEmailCheck } from '#lib/server/account-input.ts';
import { signIn } from '#lib/server/modules/platform/index.ts';
import { platformSessionToken, setPlatformSessionCookie } from '#lib/server/session-cookie.ts';
import { minutesUntil } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.platformAdmin) redirect(303, '/platform');
};

export const actions: Actions = {
	default: async (event) => {
		const input = signInForm.parse(Object.fromEntries(await event.request.formData()));
		const email = normalizedEmail(input.email);
		const back = { email: input.email };
		const problems = withEmailCheck(signInProblems(input), email);
		if (email === null || Object.keys(problems).length) return fail(400, { ...back, problems });

		const now = new Date();
		const result = await signIn(
			{ email, password: input.password, ip: event.getClientAddress(), now },
			platformSessionToken(event.cookies)
		);
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, now);
			return fail(429, { ...back, problem: result.status, minutes });
		}
		if (result.status !== 'ok') return fail(400, { ...back, problem: result.status });

		setPlatformSessionCookie(event.cookies, event.url, result.token, result.maxAge);
		redirect(303, '/platform');
	}
};
