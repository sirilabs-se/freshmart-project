import { redirect } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requireStaff(event);
	redirect(307, '/admin/orders');
};
