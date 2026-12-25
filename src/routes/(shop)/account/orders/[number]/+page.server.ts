import { error } from '@sveltejs/kit';
import { withTenant } from '#lib/server/db/index.ts';
import { ownOrder } from '#lib/server/modules/ordering/index.ts';
import { cancel } from '#lib/server/order-actions.ts';
import { privateHeaders, requireAccount } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id: accountId, storeId } = requireAccount(event);
	event.setHeaders(privateHeaders);
	const order = await withTenant(storeId, (tx) => ownOrder(tx, accountId, event.params.number));
	// An unknown number and another customer's order look alike.
	if (!order) error(404);
	// The page shows neither the email nor the order's id.
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { id, email, ...shown } = order;
	return { order: shown, asked: event.url.searchParams.has('cancel') };
};

export const actions: Actions = {
	cancel: async (event) => {
		const { id: accountId } = requireAccount(event);
		const { number } = event.params;
		return cancel(event, { accountId, number }, number);
	}
};
