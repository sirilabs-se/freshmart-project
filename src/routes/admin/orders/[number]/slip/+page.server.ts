import { error } from '@sveltejs/kit';
import { withTenant } from '#lib/server/db/index.ts';
import { staffOrder } from '#lib/server/modules/ordering/index.ts';
import { requireStaff } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id, role, storeId } = requireStaff(event);
	const order = await withTenant(storeId, (tx) =>
		staffOrder(tx, { accountId: id, role }, event.params.number)
	);
	if (!order) error(404);
	return { order, now: new Date() };
};
