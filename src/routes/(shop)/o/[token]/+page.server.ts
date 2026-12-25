import { error } from '@sveltejs/kit';
import { orderByLink } from '#lib/server/modules/ordering/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.store) error(404);
	const order = await orderByLink(locals.store.id, params.token, new Date());
	if (!order) error(404);
	// The page shows neither the email nor the order's id.
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { id, email, ...shown } = order;
	return { order: shown, placed: url.searchParams.has('placed') };
};
