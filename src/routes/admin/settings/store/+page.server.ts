import { randomUUID } from 'node:crypto';
import { withTenant } from '#lib/server/db/index.ts';
import { storeDetails } from '#lib/server/modules/tenancy/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import { submitStore } from '#lib/server/settings-editor.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const owner = requireOwner(event);
	return {
		...(await withTenant(owner.storeId, (tx) => storeDetails(tx, owner))),
		key: randomUUID(),
		saved: event.url.searchParams.has('saved')
	};
};

export const actions: Actions = {
	save: (event) => {
		return submitStore(event, requireOwner(event));
	}
};
