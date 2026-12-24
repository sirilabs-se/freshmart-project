import { fail, redirect } from '@sveltejs/kit';
import { signInProblems } from '#lib/domain/account.ts';
import { normalizedEmail, signInForm, withEmailCheck } from '#lib/server/account-input.ts';
import { mergeAfterSignIn } from '#lib/server/cart.ts';
import { sameSitePath } from '#lib/server/same-site-path.ts';
import { signIn } from '#lib/server/modules/accounts/index.ts';
import { sessionToken, setSessionCookie } from '#lib/server/session-cookie.ts';
import { minutesUntil, visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.account) redirect(303, '/');
	return { authPage: 'sign-in' as const, next: url.searchParams.get('next') ?? '' };
};

export const actions: Actions = {
	default: async (event) => {
		const input = signInForm.parse(Object.fromEntries(await event.request.formData()));
		const remember = input.remember !== undefined;
		const email = normalizedEmail(input.email);
		const back = { email: input.email, remember };
		const problems = withEmailCheck(signInProblems(input), email);
		if (email === null || Object.keys(problems).length) return fail(400, { ...back, problems });

		const visit = visitOf(event);
		const result = await signIn(
			visit,
			{ email, password: input.password, remember },
			sessionToken(event.cookies)
		);
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { ...back, problem: result.status, minutes });
		}
		if (result.status !== 'ok') return fail(400, { ...back, problem: result.status });

		const { token, cookieMaxAge } = result.session;
		setSessionCookie(event.cookies, event.url, token, cookieMaxAge);
		await mergeAfterSignIn(event, result.accountId);
		redirect(303, sameSitePath(input.next || '/', event.url));
	}
};
