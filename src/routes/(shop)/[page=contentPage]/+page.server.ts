import { error } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import { withTenant } from '#lib/server/db/index.ts';
import { renderMarkdown } from '#lib/server/markdown.ts';
import { contentPage, normalizeHostname } from '#lib/server/modules/tenancy/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, parent, url }) => {
	const store = locals.store;
	if (!store) error(404);

	const locale = getLocale();
	const text = await withTenant(store.id, (tx) => contentPage(tx, params.page, locale));
	const { shop } = await parent();
	// The layout lists the pages the store has; contact may have no text.
	if (!shop.pages.includes(params.page)) error(404);

	// handle has already sent any other hostname to the store's primary one.
	const canonical = new URL(`/${params.page}`, url);
	canonical.hostname = normalizeHostname(url.hostname);

	return {
		slug: params.page,
		html: text ? renderMarkdown(text.body) : null,
		textLocale: text?.locale ?? locale,
		canonical: canonical.href
	};
};
