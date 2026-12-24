import { error, fail, redirect } from '@sveltejs/kit';
import { registerProblems } from '#lib/domain/account.ts';
import { normalizedEmail, registerForm, withEmailCheck } from '#lib/server/account-input.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { register } from '#lib/server/modules/accounts/index.ts';
import { firstOrderOffer } from '#lib/server/modules/ordering/index.ts';
import { rememberSentTo } from '#lib/server/sent-to.ts';
import { minutesUntil, visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (locals.account) redirect(303, '/');
	if (!locals.store) error(404);
	const offer = await withTenant(locals.store.id, (tx) => firstOrderOffer(tx, new Date()));
	return { authPage: 'register' as const, offer };
};

export const actions: Actions = {
	default: async (event) => {
		const input = registerForm.parse(Object.fromEntries(await event.request.formData()));
		const terms = input.terms !== undefined;
		const email = normalizedEmail(input.email);
		const back = { email: input.email, terms };
		const problems = withEmailCheck(registerProblems({ ...input, terms }), email);
		if (email === null || Object.keys(problems).length) return fail(400, { ...back, problems });

		const visit = visitOf(event);
		const result = await register(visit, { email, password: input.password });
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { ...back, problem: result.status, minutes });
		}
		rememberSentTo(event.cookies, event.url, email, '/verify-email');
		redirect(303, '/verify-email');
	}
};
