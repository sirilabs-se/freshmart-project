import { error } from '@sveltejs/kit';
import { codeNoteOf, currentCart } from '#lib/server/cart.ts';
import { takeCodeNote } from '#lib/server/cart-cookie.ts';
import { again } from '#lib/server/order-actions.ts';
import { privateHeaders, requireAccount } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	if (!event.locals.store) error(404);
	event.setHeaders(privateHeaders);
	// The layout's cart was read when the visit began: this page reads it again.
	return {
		current: await currentCart(event),
		codeNote: codeNoteOf(takeCodeNote(event.cookies, event.url)),
		confirmClear: event.url.searchParams.has('clear')
	};
};

export const actions: Actions = {
	// "Order again" without JavaScript: the customer comes here, with what was added.
	again: async (event) => {
		requireAccount(event);
		const result = await again(event, await event.request.formData());
		if (!result) error(404);
		return { again: result.again };
	}
};
