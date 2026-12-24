import { fail, redirect } from '@sveltejs/kit';
import { newPasswordProblems } from '#lib/domain/account.ts';
import { resetForm } from '#lib/server/account-input.ts';
import { resetLinkWorks, resetPassword } from '#lib/server/modules/accounts/index.ts';
import { clearSessionCookie } from '#lib/server/session-cookie.ts';
import { minutesUntil, visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

/** Opening a link changes nothing. It works for someone who is signed in too. */
export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
	// As on /verify-email: the address holds the token.
	setHeaders({ 'referrer-policy': 'strict-origin', 'x-robots-tag': 'noindex' });
	const page = { authPage: 'reset-password' as const };
	if (url.searchParams.has('done')) return { ...page, view: 'done' as const };

	const token = url.searchParams.get('token');
	const works =
		token !== null && locals.store && (await resetLinkWorks(locals.store.id, token, new Date()));
	return works
		? { ...page, view: 'password' as const, token }
		: { ...page, view: 'bad-link' as const };
};

export const actions: Actions = {
	default: async (event) => {
		const input = resetForm.parse(Object.fromEntries(await event.request.formData()));
		const problems = newPasswordProblems(input);
		if (Object.keys(problems).length) return fail(400, { problems });

		const visit = visitOf(event);
		const result = await resetPassword(visit, input);
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { problem: result.status, minutes });
		}
		// The load function shows that the link does not work.
		if (result.status !== 'ok') return fail(400, { problem: result.status });

		// Every session of the account has ended, this browser's too if it was one of them.
		if (event.locals.account?.id === result.accountId) clearSessionCookie(event.cookies, event.url);
		redirect(303, '/reset-password?done');
	}
};
