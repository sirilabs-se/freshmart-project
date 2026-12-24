import { error } from '@sveltejs/kit';
import { withTenant } from '#lib/server/db/index.ts';
import { listCategories } from '#lib/server/modules/catalogue/index.ts';
import { defaultBranch, storeSettings } from '#lib/server/modules/tenancy/index.ts';
import type { LayoutServerLoad } from './$types';

/** What the header, menu and footer show. */
export const load: LayoutServerLoad = async ({ locals }) => {
	const store = locals.store;
	if (!store) error(404);

	const { settings, branch, categories } = await withTenant(store.id, async (tx) => ({
		settings: await storeSettings(tx),
		branch: await defaultBranch(tx),
		categories: await listCategories(tx)
	}));

	return {
		templateName: settings?.template ?? 'classic',
		shop: {
			name: store.name,
			defaultLocale: store.defaultLocale,
			tagline: settings?.tagline ?? null,
			brandColor: settings?.brandColor ?? null,
			accentColor: settings?.accentColor ?? null,
			legalName: settings?.legalName ?? null,
			orgNumber: settings?.orgNumber ?? null,
			contactEmail: settings?.contactEmail ?? null,
			contactPhone: settings?.contactPhone ?? null,
			contactAddress: settings?.contactAddress ?? null,
			facebookUrl: settings?.facebookUrl ?? null,
			instagramUrl: settings?.instagramUrl ?? null,
			xUrl: settings?.xUrl ?? null,
			openingHours: branch?.openingHours ?? null,
			deliveryText: branch?.deliveryText ?? null,
			freeDeliveryFromOre: branch?.freeDeliveryFromOre ?? null,
			categories: categories.map(({ slug, name }) => ({ slug, name })),
			year: new Date().getFullYear()
		}
	};
};
