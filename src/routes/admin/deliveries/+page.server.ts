import { withTenant } from '#lib/server/db/index.ts';
import { staffDeliveries } from '#lib/server/modules/ordering/index.ts';
import { requireStaff } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id, role, storeId } = requireStaff(event);
	const orders = await withTenant(storeId, (tx) => staffDeliveries(tx, { accountId: id, role }));
	return { orders };
};
