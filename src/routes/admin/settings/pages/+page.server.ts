import { withTenant } from '#lib/server/db/index.ts';
import { pageOverview } from '#lib/server/modules/tenancy/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	return withTenant(storeId, (tx) => pageOverview(tx));
};
