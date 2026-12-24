import { error } from '@sveltejs/kit';
import { orderedAllergens, shortened } from '#lib/domain/product-page.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { productPage } from '#lib/server/modules/catalogue/index.ts';
import { defaultBranch, normalizeHostname } from '#lib/server/modules/tenancy/index.ts';
import { productJsonLd, sharePicture } from '#lib/server/product-meta.ts';
import { productSummary } from '#lib/server/product-summary.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const store = locals.store;
	if (!store) error(404);

	const found = await withTenant(store.id, async (tx) => {
		const branch = await defaultBranch(tx);
		if (!branch) return null;
		const at = { branchId: branch.id, now: Temporal.Now.instant() };
		return productPage(tx, params.slug, at, store.defaultLocale);
	});
	if (!found) error(404);
	const { product, related } = found;

	// handle has already sent other hostnames to the primary one.
	const canonical = new URL(`/p/${product.slug}`, url);
	canonical.hostname = normalizeHostname(url.hostname);

	const summary = productSummary(product);
	const picture = sharePicture(summary.image, canonical.origin);

	return {
		// Also the description in the page's head; without one, the store's tagline is used.
		description: product.description ? shortened(product.description) : undefined,
		canonical: canonical.href,
		picture,
		jsonLd: productJsonLd({
			name: product.name,
			description: product.description,
			picture,
			priceOre: product.priceOre,
			isAvailable: product.isAvailable,
			address: canonical.href
		}),
		product: {
			...summary,
			category: product.category,
			description: product.description,
			storage: product.storage,
			ingredients: product.ingredients,
			allergens: orderedAllergens(product.allergens)
		},
		related: related.map(productSummary)
	};
};
