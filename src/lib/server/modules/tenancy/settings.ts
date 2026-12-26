// What a store shows about itself on its own pages.
import type { TenantTx } from '#lib/server/db/index.ts';
import { tenantSettings } from '#lib/server/db/schema/index.ts';

export type StoreSettings = {
	template: string;
	tagline: string | null;
	logoKey: string | null;
	faviconKey: string | null;
	/** `#rrggbb`, or empty for the template's own colour. */
	brandColor: string | null;
	accentColor: string | null;
	legalName: string | null;
	orgNumber: string | null;
	contactEmail: string | null;
	contactPhone: string | null;
	contactAddress: string | null;
	facebookUrl: string | null;
	instagramUrl: string | null;
	xUrl: string | null;
};

/** Only web addresses become links: never `javascript:` or the like. */
const webAddress = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : null);

/** The store's settings, or null if it has none. */
export async function storeSettings(tx: TenantTx): Promise<StoreSettings | null> {
	const [row] = await tx
		.select({
			template: tenantSettings.template,
			tagline: tenantSettings.tagline,
			logoKey: tenantSettings.logoKey,
			faviconKey: tenantSettings.faviconKey,
			brandColor: tenantSettings.brandColor,
			accentColor: tenantSettings.accentColor,
			legalName: tenantSettings.legalName,
			orgNumber: tenantSettings.orgNumber,
			contactEmail: tenantSettings.contactEmail,
			contactPhone: tenantSettings.contactPhone,
			contactAddress: tenantSettings.contactAddress,
			facebookUrl: tenantSettings.facebookUrl,
			instagramUrl: tenantSettings.instagramUrl,
			xUrl: tenantSettings.xUrl
		})
		.from(tenantSettings);
	if (!row) return null;
	return {
		...row,
		facebookUrl: webAddress(row.facebookUrl),
		instagramUrl: webAddress(row.instagramUrl),
		xUrl: webAddress(row.xUrl)
	};
}
