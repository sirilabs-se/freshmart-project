import { error } from '@sveltejs/kit';
import { withTenant, type TenantTx } from '#lib/server/db/index.ts';
import {
	homeProducts,
	listCategories,
	productsByIds,
	type At
} from '#lib/server/modules/catalogue/index.ts';
import { firstOrderOffer, lastDelivered } from '#lib/server/modules/ordering/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import { productSummary } from '#lib/server/product-summary.ts';
import { imageUrl } from '#lib/server/storage/image-url.ts';
import type { PageServerLoad } from './$types';

const mostFeatured = 8;
const mostDeals = 3;
const mostAgain = 6;

/** Up to 6 products of the last delivered order that can be bought now. */
async function orderAgainFrom(tx: TenantTx, accountId: string, at: At) {
	const order = await lastDelivered(tx, accountId);
	if (!order) return null;
	const found = await productsByIds(
		tx,
		order.items.map((item) => item.productId),
		at
	);
	const buyable = order.items
		.flatMap(({ productId }) => found.find((product) => product.id === productId) ?? [])
		.filter((product) => product.isAvailable)
		.slice(0, mostAgain);
	if (!buyable.length) return null;
	const { number, placedAt } = order;
	const productIds = buyable.map((product) => product.id);
	return { number, placedAt, productIds, products: buyable.map(productSummary) };
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const store = locals.store;
	if (!store) error(404);

	const accountId = locals.account?.id;
	const { categories, products, offer, again } = await withTenant(store.id, async (tx) => {
		const branch = await defaultBranch(tx);
		return {
			again:
				accountId && branch
					? await orderAgainFrom(tx, accountId, {
							branchId: branch.id,
							now: Temporal.Now.instant()
						})
					: null,
			categories: await listCategories(tx),
			products: branch
				? await homeProducts(tx, { branchId: branch.id, now: Temporal.Now.instant() })
				: { featured: [], deals: [], organic: [] },
			// Only visitors who are not signed in are told about the first-order code.
			offer: locals.account ? null : await firstOrderOffer(tx, new Date())
		};
	});

	// A collection has a tile when it has a product, with that product's picture.
	const collections = [
		{ slug: 'organic', of: products.organic },
		{ slug: 'deals', of: products.deals }
	].filter(({ of }) => of.length);

	return {
		// Right after someone deleted their account; signing in ends it.
		accountDeleted: url.searchParams.has('deleted') && !locals.account,
		content: {
			tiles: [
				...categories.map(({ slug, name, imageKey }) => ({
					slug,
					name,
					image: imageUrl(imageKey)
				})),
				...collections.map(({ slug, of }) => ({
					slug,
					name: null,
					image: imageUrl(of[0].imageKey)
				}))
			],
			featured: products.featured.slice(0, mostFeatured).map(productSummary),
			deals: products.deals.slice(0, mostDeals).map(productSummary),
			offer,
			again
		}
	};
};
