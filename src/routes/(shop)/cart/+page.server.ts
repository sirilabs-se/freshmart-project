import { error } from '@sveltejs/kit';
import { currentCart } from '#lib/server/cart.ts';
import { privateHeaders } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	if (!event.locals.store) error(404);
	event.setHeaders(privateHeaders);
	// The layout's cart was read when the visit began: this page reads it again.
	return {
		current: await currentCart(event),
		confirmClear: event.url.searchParams.has('clear')
	};
};
