import { error } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import { withTenant } from '#lib/server/db/index.ts';
import { listCategories } from '#lib/server/modules/catalogue/index.ts';
import { accountEmail } from '#lib/server/modules/accounts/index.ts';
import {
	contentPageList,
	defaultBranch,
	storeSettings
} from '#lib/server/modules/tenancy/index.ts';
import type { LayoutServerLoad } from './$types';

/** What the header, menu and footer show. */
export const load: LayoutServerLoad = async ({ locals }) => {
	const store = locals.store;
	if (!store) error(404);

	const locale = getLocale();
	const { settings, branch, categories, texts, email } = await withTenant(store.id, async (tx) => ({
		settings: await storeSettings(tx),
		branch: await defaultBranch(tx),
		categories: await listCategories(tx),
		texts: await contentPageList(tx, locale),
		email: locals.account ? await accountEmail(tx, locals.account.id) : null
	}));
	// The contact page also works without a text, from the contact details.
	const pages = new Set(texts.map(({ slug }) => slug));
	if (settings?.contactEmail || settings?.contactPhone || settings?.contactAddress)
		pages.add('contact');

	return {
		templateName: settings?.template ?? 'classic',
		account: email ? { email } : null,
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
			deliveryFeeOre: branch?.deliveryFeeOre ?? null,
			categories: categories.map(({ slug, name }) => ({ slug, name })),
			year: new Date().getFullYear(),
			pages: [...pages]
		}
	};
};
