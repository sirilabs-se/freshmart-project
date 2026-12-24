import { error } from '@sveltejs/kit';
import { filterAndSort, listOptions } from '#lib/domain/product-list.ts';
import { parseListQuery } from '#lib/server/list-query.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { cleanSearchText, searchProducts } from '#lib/server/modules/catalogue/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import { productSummary } from '#lib/server/product-summary.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const store = locals.store;
	if (!store) error(404);
	const q = cleanSearchText(url.searchParams.get('q'));

	const found = await withTenant(store.id, async (tx) => {
		const branch = await defaultBranch(tx);
		if (!branch) return [];
		return searchProducts(tx, q, { branchId: branch.id, now: Temporal.Now.instant() });
	});

	const options = listOptions(found, store.defaultLocale);
	const query = parseListQuery(url.searchParams, options, {}, q);
	const matching = filterAndSort(found, query, store.defaultLocale);

	return {
		list: {
			path: '/search',
			slug: 'search',
			category: null,
			query,
			options,
			total: matching.length,
			all: found.length,
			products: matching.slice(0, query.show).map(productSummary)
		}
	};
};
