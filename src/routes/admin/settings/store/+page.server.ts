import { randomUUID } from 'node:crypto';
import { withTenant } from '#lib/server/db/index.ts';
import { storeDetails } from '#lib/server/modules/tenancy/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import { submitStore } from '#lib/server/settings-editor.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	return {
		...(await withTenant(storeId, (tx) => storeDetails(tx))),
		key: randomUUID(),
		saved: event.url.searchParams.has('saved')
	};
};

export const actions: Actions = {
	save: (event) => {
		const { storeId } = requireOwner(event);
		return submitStore(event, storeId);
	}
};
