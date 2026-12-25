import { error } from '@sveltejs/kit';
import { orderByLink } from '#lib/server/modules/ordering/index.ts';
import { cancel } from '#lib/server/order-actions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.store) error(404);
	const order = await orderByLink(locals.store.id, params.token, new Date());
	if (!order) error(404);
	// The page shows neither the email nor the order's id.
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { id, email, ...shown } = order;
	// The thanks are for an order that has not moved on: later the address shows the order.
	const placed = url.searchParams.has('placed') && order.status === 'placed';
	return { order: shown, placed, asked: url.searchParams.has('cancel') };
};

export const actions: Actions = {
	cancel: async (event) => {
		const { locals, params } = event;
		if (!locals.store) error(404);
		// A wrong link and an expired one find nothing to cancel.
		const order = await orderByLink(locals.store.id, params.token, new Date());
		if (!order) error(404);
		return cancel(event, { linkToken: params.token }, order.number);
	}
};
