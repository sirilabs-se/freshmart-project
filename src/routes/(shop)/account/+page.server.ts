import { redirect } from '@sveltejs/kit';
import { requireAccount } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requireAccount(event);
	redirect(303, '/account/profile');
};
