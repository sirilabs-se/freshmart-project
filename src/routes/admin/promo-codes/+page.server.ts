import { withTenant } from '#lib/server/db/index.ts';
import { adminPromoCodes } from '#lib/server/modules/ordering/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	return { codes: await withTenant(storeId, (tx) => adminPromoCodes(tx, new Date())) };
};
