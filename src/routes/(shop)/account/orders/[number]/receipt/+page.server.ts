import { error } from '@sveltejs/kit';
import { withTenant } from '#lib/server/db/index.ts';
import { ownReceipt } from '#lib/server/modules/ordering/index.ts';
import { privateHeaders, requireAccount } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id: accountId, storeId } = requireAccount(event);
	event.setHeaders(privateHeaders);
	const receipt = await withTenant(storeId, (tx) => ownReceipt(tx, accountId, event.params.number));
	// Unknown, another customer's and not delivered look alike.
	if (!receipt) error(404);
	return { receipt };
};
