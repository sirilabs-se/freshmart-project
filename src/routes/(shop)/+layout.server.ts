import { error } from '@sveltejs/kit';
import { takeCartNote } from '#lib/server/cart-cookie.ts';
import { currentCart } from '#lib/server/cart.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { withTenant } from '#lib/server/db/index.ts';
import { listCategories } from '#lib/server/modules/catalogue/index.ts';
import { headerAccount } from '#lib/server/modules/accounts/index.ts';
import {
	contentPageList,
	defaultBranch,
	storeSettings
} from '#lib/server/modules/tenancy/index.ts';
import { iconUrls, imageUrl } from '#lib/server/storage/image-url.ts';
import { smallPicture } from '#lib/ui/picture.ts';
import type { LayoutServerLoad } from './$types';

const cartNotes = ['at-max', 'full', 'unavailable', 'gone', 'too-many'] as const;
/** Only what this app writes there. */
const cartNoteOf = (note: string | null) => cartNotes.find((known) => known === note) ?? null;

/** What the header, menu and footer show. */
export const load: LayoutServerLoad = async (event) => {
	const { locals, cookies, url } = event;
	const store = locals.store;
	if (!store) error(404);

	const locale = getLocale();
	const { settings, branch, categories, texts, account } = await withTenant(
		store.id,
		async (tx) => ({
			settings: await storeSettings(tx),
			branch: await defaultBranch(tx),
			categories: await listCategories(tx),
			texts: await contentPageList(tx, locale),
			account: locals.account ? await headerAccount(tx, locals.account.id) : null
		})
	);
	// The contact page also works without a text, from the contact details.
	const pages = new Set(texts.map(({ slug }) => slug));
	if (settings?.contactEmail || settings?.contactPhone || settings?.contactAddress)
		pages.add('contact');

	const logo = imageUrl(settings?.logoKey ?? null);
	return {
		templateName: settings?.template ?? 'classic',
		account: account && { ...account, admin: locals.account?.role !== 'customer' },
		cart: await currentCart(event),
		cartNote: cartNoteOf(takeCartNote(cookies, url)),
		icons: iconUrls(settings?.faviconKey ?? null),
		shop: {
			name: store.name,
			defaultLocale: store.defaultLocale,
			tagline: settings?.tagline ?? null,
			logo: logo && smallPicture(logo),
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
