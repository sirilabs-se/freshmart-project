import { error } from '@sveltejs/kit';
import { DEV_PAGES, PLATFORM_DOMAIN } from '$app/env/private';
import { addTestMessage, recentMessages } from '#lib/server/dev-messages.ts';
import type { Actions, PageServerLoad } from './$types';

// A page for developers only. It does not exist unless DEV_PAGES is "true".
export const load: PageServerLoad = async () => {
	if (!DEV_PAGES) error(404, 'Not found');
	return { messages: await recentMessages() };
};

export const actions: Actions = {
	default: async ({ url }) => {
		if (!DEV_PAGES) error(404, 'Not found');
		return { added: await addTestMessage(PLATFORM_DOMAIN, url) };
	}
};
