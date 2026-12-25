import { orderSearch, orderStatus } from '#lib/domain/order.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { staffOrders } from '#lib/server/modules/ordering/index.ts';
import { requireStaff } from '#lib/server/require-account.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { accountId, role, storeId } = actorOf(event);
	const query = event.url.searchParams;
	const tab = orderStatus(query.get('tab'));
	const search = orderSearch(query.get('q') ?? '').text;
	const page = Math.trunc(Number(query.get('page'))) || 1;
	const found = await withTenant(storeId, (tx) =>
		staffOrders(tx, { accountId, role }, { tab, search, page })
	);
	return { ...found, tab, search, now: new Date() };
};

function actorOf(event: Parameters<PageServerLoad>[0]) {
	const { id, role, storeId } = requireStaff(event);
	return { accountId: id, role, storeId };
}
