import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// handle decides first, also for an address with a slash at the end: an unknown hostname
// gets its own 404, never a redirect.
export const trailingSlash = 'ignore';

export const load: PageServerLoad = () => error(404);
