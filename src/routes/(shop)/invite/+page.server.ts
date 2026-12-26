import { fail, redirect } from '@sveltejs/kit';
import { newPasswordProblems, textProblem, type Problems } from '#lib/domain/account.ts';
import { acceptInviteForm } from '#lib/server/account-input.ts';
import { acceptInvite, findInvite } from '#lib/server/modules/accounts/index.ts';
import { clearSessionCookie } from '#lib/server/session-cookie.ts';
import { minutesUntil, visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

/** Opening a link changes nothing. It works for someone who is signed in too. */
export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
	// As on /reset-password: the address holds the token.
	setHeaders({ 'referrer-policy': 'strict-origin', 'x-robots-tag': 'noindex' });
	const page = { authPage: 'invite' as const };
	if (url.searchParams.has('done')) return { ...page, view: 'done' as const };

	const token = url.searchParams.get('token');
	const found =
		token !== null && locals.store && (await findInvite(locals.store.id, token, new Date()));
	if (!found) return { ...page, view: 'bad-link' as const };
	return {
		...page,
		view: 'accept' as const,
		token,
		role: found.role,
		firstName: found.firstName ?? '',
		lastName: found.lastName ?? ''
	};
};

export const actions: Actions = {
	default: async (event) => {
		const input = acceptInviteForm.parse(Object.fromEntries(await event.request.formData()));
		const { firstName, lastName } = input;
		const problems: Problems = Object.fromEntries(
			Object.entries({
				firstName: textProblem(firstName, 'firstName'),
				lastName: textProblem(lastName, 'lastName'),
				...newPasswordProblems(input)
			}).filter(([, problem]) => problem)
		);
		const values = { firstName, lastName };
		if (Object.keys(problems).length) return fail(400, { problems, values });

		const visit = visitOf(event);
		const result = await acceptInvite(visit, input);
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { problem: result.status, minutes, values });
		}
		// The load function shows that the link does not work.
		if (result.status !== 'ok') return fail(400, { problem: result.status, values });

		// Every session of the account has ended, this browser's too if it was one of them.
		if (event.locals.account?.id === result.accountId) clearSessionCookie(event.cookies, event.url);
		redirect(303, '/invite?done');
	}
};
