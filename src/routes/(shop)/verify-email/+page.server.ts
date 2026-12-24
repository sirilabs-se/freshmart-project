import { fail, redirect } from '@sveltejs/kit';
import { emailProblem, givenPasswordProblem } from '#lib/domain/account.ts';
import { confirmForm, emailForm, normalizedEmail } from '#lib/server/account-input.ts';
import { confirm, linkWorks, newLink } from '#lib/server/modules/accounts/index.ts';
import { mergeAfterSignIn } from '#lib/server/cart.ts';
import { forgetSentTo, rememberSentTo, sentTo } from '#lib/server/sent-to.ts';
import { sessionToken, setSessionCookie } from '#lib/server/session-cookie.ts';
import { minutesUntil, visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

/** Which of the page's four faces to show. Opening a link changes nothing. */
export const load: PageServerLoad = async ({ locals, url, cookies, setHeaders }) => {
	// The address holds the token. Other sites get at most the store's address, never the path.
	// Not `no-referrer`: then a form posted without JavaScript has `Origin: null` and is refused.
	setHeaders({ 'referrer-policy': 'strict-origin', 'x-robots-tag': 'noindex' });
	const page = { authPage: 'verify-email' as const };

	const token = url.searchParams.get('token');
	if (token !== null) {
		const works = locals.store && (await linkWorks(locals.store.id, token, new Date()));
		return works
			? { ...page, view: 'password' as const, token }
			: { ...page, view: 'bad-link' as const };
	}
	const email = sentTo(cookies);
	return email ? { ...page, view: 'sent' as const, email } : { ...page, view: 'new-link' as const };
};

export const actions: Actions = {
	confirm: async (event) => {
		const input = confirmForm.parse(Object.fromEntries(await event.request.formData()));
		const password = givenPasswordProblem(input.password);
		if (password) return fail(400, { problems: { password } });

		const visit = visitOf(event);
		const result = await confirm(visit, input, sessionToken(event.cookies));
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { problem: result.status, minutes });
		}
		// The load function shows that the link does not work.
		if (result.status !== 'ok') return fail(400, { problem: result.status });

		const { token, cookieMaxAge } = result.session;
		setSessionCookie(event.cookies, event.url, token, cookieMaxAge);
		await mergeAfterSignIn(event, result.accountId);
		forgetSentTo(event.cookies, event.url, '/verify-email');
		redirect(303, '/');
	},

	link: async (event) => {
		const input = emailForm.parse(Object.fromEntries(await event.request.formData()));
		const email = normalizedEmail(input.email);
		if (email === null) {
			const problem = emailProblem(input.email) ?? 'invalid';
			return fail(400, { email: input.email, problems: { email: problem } });
		}
		const visit = visitOf(event);
		const result = await newLink(visit, email);
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { email: input.email, problem: result.status, minutes });
		}
		const again = sentTo(event.cookies) === email && !event.url.searchParams.has('token');
		rememberSentTo(event.cookies, event.url, email, '/verify-email');
		if (!again) redirect(303, '/verify-email');
		return { resent: true };
	}
};
