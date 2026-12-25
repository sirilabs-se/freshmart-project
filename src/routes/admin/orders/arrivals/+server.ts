// How many new orders have come since the list was read. The list asks while it is seen.
import { error, json } from '@sveltejs/kit';
import { z } from 'zod';
import { withTenant } from '#lib/server/db/index.ts';
import { newOrders } from '#lib/server/modules/ordering/index.ts';
import { requireStaff } from '#lib/server/require-account.ts';
import type { RequestHandler } from './$types';

export const trailingSlash = 'ignore';

export const GET: RequestHandler = async (event) => {
	const { id, role, storeId } = requireStaff(event);
	const since = z.uuid().safeParse(event.url.searchParams.get('since'));
	if (!since.success) error(400);
	const orders = await withTenant(storeId, (tx) =>
		newOrders(tx, { accountId: id, role }, since.data)
	);
	return json({ orders });
};
