import { error } from '@sveltejs/kit';
import { DEV_PAGES } from '$app/env/private';
import type { PageServerLoad } from './$types';

// A page for developers only. It does not exist unless DEV_PAGES is "true".
export const load: PageServerLoad = () => {
	if (!DEV_PAGES) error(404, 'Not found');
};
