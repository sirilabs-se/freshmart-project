// Suggestions while someone types in the search field. Plain data; the field words it.
import { error, json } from '@sveltejs/kit';
import { m } from '#lib/paraglide/messages.js';
import { withTenant } from '#lib/server/db/index.ts';
import { suggestions } from '#lib/server/search-suggestions.ts';
import {
	cleanSearchText,
	listCategories,
	searchProducts
} from '#lib/server/modules/catalogue/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	const store = locals.store;
	if (!store) error(404);
	const q = cleanSearchText(url.searchParams.get('q'));
	if (q.length < 2) return json({ categories: [], products: [] });

	const found = await withTenant(store.id, async (tx) => {
		const branch = await defaultBranch(tx);
		const at = branch && { branchId: branch.id, now: Temporal.Now.instant() };
		return {
			categories: await listCategories(tx),
			products: at ? await searchProducts(tx, q, at) : []
		};
	});
	const collections = [
		{ slug: 'organic', match: m.organic() },
		{ slug: 'deals', match: m.weekly_deals() }
	];

	return json(suggestions(q, found, collections, store.defaultLocale));
};
