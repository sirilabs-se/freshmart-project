import { requireOwner } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requireOwner(event);
};
