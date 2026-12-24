import { clearCartCookie } from '#lib/server/cart-cookie.ts';
import { fail, redirect } from '@sveltejs/kit';
import {
	changePasswordProblems,
	deleteAccountProblems,
	detailsProblems
} from '#lib/domain/account.ts';
import { deleteAccountForm, detailsForm, passwordForm } from '#lib/server/account-input.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	changePassword,
	deleteAccount,
	profileOf,
	saveDetails
} from '#lib/server/modules/accounts/index.ts';
import { privateHeaders, requireAccount } from '#lib/server/require-account.ts';
import { clearSessionCookie, sessionToken } from '#lib/server/session-cookie.ts';
import { minutesUntil, visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

const dones = ['details', 'password'] as const;

export const load: PageServerLoad = async (event) => {
	const account = requireAccount(event);
	event.setHeaders(privateHeaders);
	const profile = await withTenant(account.storeId, (tx) => profileOf(tx, account.id));
	// Deleted since the session was looked up.
	if (!profile) redirect(303, '/login');

	const query = event.url.searchParams.get('done');
	const { role, ...details } = profile;
	return {
		profile: { ...details, canDelete: role === 'customer' },
		done: dones.find((name) => name === query) ?? null
	};
};

export const actions: Actions = {
	details: async (event) => {
		const account = requireAccount(event);
		const input = detailsForm.parse(Object.fromEntries(await event.request.formData()));
		const problems = detailsProblems(input);
		if (Object.keys(problems).length) {
			return fail(400, { section: 'details' as const, problems, values: input });
		}
		await withTenant(account.storeId, (tx) => saveDetails(tx, account.id, input));
		redirect(303, '/account/profile?done=details');
	},

	password: async (event) => {
		const account = requireAccount(event);
		const input = passwordForm.parse(Object.fromEntries(await event.request.formData()));
		const section = 'password' as const;
		const problems = changePasswordProblems(input);
		if (Object.keys(problems).length) return fail(400, { section, problems });

		const visit = visitOf(event);
		const result = await changePassword(
			visit,
			{ accountId: account.id, current: input.current, password: input.password },
			sessionToken(event.cookies)!
		);
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { section, problem: result.status, minutes });
		}
		if (result.status !== 'ok') {
			return fail(400, { section, problems: { current: result.status } });
		}
		redirect(303, '/account/profile?done=password');
	},

	delete: async (event) => {
		const account = requireAccount(event);
		const input = deleteAccountForm.parse(Object.fromEntries(await event.request.formData()));
		const section = 'delete' as const;
		const problems = deleteAccountProblems(input);
		if (Object.keys(problems).length) return fail(400, { section, problems });

		const visit = visitOf(event);
		const result = await deleteAccount(visit, {
			accountId: account.id,
			password: input.deletePassword
		});
		if (result.status === 'too-many') {
			const minutes = minutesUntil(result.retryAt, visit.now);
			return fail(429, { section, problem: result.status, minutes });
		}
		if (result.status === 'staff') return fail(403, { section, problem: result.status });
		if (result.status !== 'ok') {
			return fail(400, { section, problems: { deletePassword: result.status } });
		}
		clearSessionCookie(event.cookies, event.url);
		clearCartCookie(event.cookies, event.url);
		redirect(303, '/?deleted');
	}
};
