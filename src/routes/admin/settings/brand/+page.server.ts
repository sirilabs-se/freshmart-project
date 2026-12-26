import { randomUUID } from 'node:crypto';
import { iconUrls, imageUrl } from '#lib/server/storage/image-url.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { brandSettings } from '#lib/server/modules/tenancy/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import { submitBrand } from '#lib/server/settings-editor.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	const found = await withTenant(storeId, (tx) => brandSettings(tx));
	const { logoKey, faviconKey, ...shown } = found;
	return {
		...shown,
		logo: imageUrl(logoKey),
		favicon: iconUrls(faviconKey)?.apple ?? null,
		key: randomUUID(),
		saved: event.url.searchParams.has('saved')
	};
};

export const actions: Actions = {
	save: (event) => {
		const { storeId } = requireOwner(event);
		return submitBrand(event, storeId);
	}
};
