// A store's own texts: terms, privacy, delivery, returns and contact. Each comes in the asked
// language if the store has it, otherwise in the store's default language.
import { and, eq, inArray } from 'drizzle-orm';
import type { ContentSlug } from '#lib/domain/content-pages.ts';
import type { TenantTx } from '#lib/server/db/index.ts';
import { contentPages, tenantSettings } from '#lib/server/db/schema/index.ts';

type Locale = 'sv' | 'en';

/** The asked language first, then the store's own. */
async function languages(tx: TenantTx, locale: Locale): Promise<Locale[]> {
	const [settings] = await tx
		.select({ defaultLocale: tenantSettings.defaultLocale })
		.from(tenantSettings);
	const fallback = (settings?.defaultLocale ?? 'sv') as Locale;
	return fallback === locale ? [locale] : [locale, fallback];
}

/** One page's text and the language it is in, or null. */
export async function contentPage(
	tx: TenantTx,
	slug: ContentSlug,
	locale: Locale
): Promise<{ body: string; locale: Locale } | null> {
	const wanted = await languages(tx, locale);
	const rows = await tx
		.select({ body: contentPages.body, locale: contentPages.locale })
		.from(contentPages)
		.where(and(eq(contentPages.slug, slug), inArray(contentPages.locale, wanted)));
	const row = wanted.map((l) => rows.find((r) => r.locale === l)).find(Boolean);
	return row ? { body: row.body, locale: row.locale as Locale } : null;
}

/** Which pages have a text, and the language each would be shown in. */
export async function contentPageList(
	tx: TenantTx,
	locale: Locale
): Promise<{ slug: ContentSlug; locale: Locale }[]> {
	const wanted = await languages(tx, locale);
	const rows = await tx
		.select({ slug: contentPages.slug, locale: contentPages.locale })
		.from(contentPages)
		.where(inArray(contentPages.locale, wanted));
	const found = new Map<ContentSlug, Locale>();
	for (const language of wanted)
		for (const row of rows)
			if (row.locale === language && !found.has(row.slug as ContentSlug))
				found.set(row.slug as ContentSlug, language);
	return [...found].map(([slug, l]) => ({ slug, locale: l }));
}
