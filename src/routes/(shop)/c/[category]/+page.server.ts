import { error } from '@sveltejs/kit';
import { filterAndSort, listOptions } from '#lib/domain/product-list.ts';
import { parseListQuery } from '#lib/server/list-query.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	listCategories,
	organicProducts,
	productsInCategory,
	weeklyDeals
} from '#lib/server/modules/catalogue/index.ts';
import { defaultBranch, normalizeHostname } from '#lib/server/modules/tenancy/index.ts';
import { productSummary } from '#lib/server/product-summary.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const store = locals.store;
	if (!store) error(404);
	const slug = params.category;

	const found = await withTenant(store.id, async (tx) => {
		const collection = slug === 'organic' || slug === 'deals';
		const category = collection
			? null
			: (await listCategories(tx)).find((each) => each.slug === slug);
		if (category === undefined) return null;

		const branch = await defaultBranch(tx);
		if (!branch) return { category, products: [] };
		const at = { branchId: branch.id, now: Temporal.Now.instant() };
		const products =
			slug === 'organic'
				? await organicProducts(tx, at)
				: slug === 'deals'
					? await weeklyDeals(tx, at)
					: await productsInCategory(tx, slug, at);
		return { category, products };
	});
	if (!found) error(404);

	// Names and types are in the store's language, whatever language the page is in.
	const options = listOptions(found.products, store.defaultLocale);
	const query = parseListQuery(url.searchParams, options, {
		organic: slug === 'organic',
		offer: slug === 'deals'
	});
	const matching = filterAndSort(found.products, query, store.defaultLocale);

	// The address without filters. handle has already sent other hostnames to the primary one.
	const canonical = new URL(`/c/${slug}`, url);
	canonical.hostname = normalizeHostname(url.hostname);

	return {
		canonical: canonical.href,
		list: {
			path: `/c/${slug}`,
			slug,
			category: found.category && { name: found.category.name, intro: found.category.intro },
			query,
			options,
			total: matching.length,
			all: found.products.length,
			products: matching.slice(0, query.show).map(productSummary)
		}
	};
};
