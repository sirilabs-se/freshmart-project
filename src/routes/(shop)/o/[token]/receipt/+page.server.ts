import { error } from '@sveltejs/kit';
import { receiptByLink } from '#lib/server/modules/ordering/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.store) error(404);
	const receipt = await receiptByLink(locals.store.id, params.token, new Date());
	// A wrong link, an old one and an order that is not delivered look alike.
	if (!receipt) error(404);
	return { receipt };
};
