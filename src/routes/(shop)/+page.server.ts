import { error } from '@sveltejs/kit';
import { withTenant } from '#lib/server/db/index.ts';
import { homeProducts, listCategories } from '#lib/server/modules/catalogue/index.ts';
import { firstOrderOffer } from '#lib/server/modules/ordering/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import { productSummary } from '#lib/server/product-summary.ts';
import { imageUrl } from '#lib/server/storage/image-url.ts';
import type { PageServerLoad } from './$types';

const mostFeatured = 8;
const mostDeals = 3;

export const load: PageServerLoad = async ({ locals, url }) => {
	const store = locals.store;
	if (!store) error(404);

	const { categories, products, offer } = await withTenant(store.id, async (tx) => {
		const branch = await defaultBranch(tx);
		return {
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
			offer
		}
	};
};
