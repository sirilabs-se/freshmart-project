import { error } from '@sveltejs/kit';
import { orderFilter } from '#lib/domain/order.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { cartProducts, cleanSearchText } from '#lib/server/modules/catalogue/index.ts';
import { listOrders } from '#lib/server/modules/ordering/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import { cancel } from '#lib/server/order-actions.ts';
import { privateHeaders, requireAccount } from '#lib/server/require-account.ts';
import { imageUrl } from '#lib/server/storage/image-url.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id: accountId, storeId } = requireAccount(event);
	event.setHeaders(privateHeaders);
	const address = event.url.searchParams;
	const search = cleanSearchText(address.get('q'));
	const filter = orderFilter(address.get('status'));
	const page = Math.trunc(Number(address.get('page'))) || 1;

	const list = await withTenant(storeId, async (tx) => {
		const found = await listOrders(tx, accountId, { search, filter, page });
		const branch = await defaultBranch(tx);
		// The pictures are of the products as they are now.
		const ids = found.orders.flatMap((order) => order.products.map((item) => item.productId));
		const products = branch
			? await cartProducts(tx, [...new Set(ids)], {
					branchId: branch.id,
					now: Temporal.Now.instant()
				})
			: new Map<string, { imageKey: string | null }>();
		return {
			...found,
			orders: found.orders.map((order) => ({
				...order,
				products: order.products.map(({ productId, name, quantity }) => ({
					productId,
					name,
					quantity,
					image: imageUrl(products.get(productId)?.imageKey ?? null)
				}))
			}))
		};
	});
	return { view: { ...list, search, filter, asked: address.get('cancel') } };
};

export const actions: Actions = {
	cancel: async (event) => {
		const { id: accountId } = requireAccount(event);
		const number = (await event.request.formData()).get('number');
		if (typeof number !== 'string') error(400, 'Bad request');
		return cancel(event, { accountId, number }, number);
	}
};
