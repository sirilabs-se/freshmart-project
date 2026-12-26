// The owner writes the store's pages (ADM-7). Two people at once: the form carries a hash of the
// text it was opened with. The role is checked again for every change.
import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import {
	contentLocales,
	contentSlugs,
	marksIn,
	maxPageLength,
	pageLength,
	type ContentLocale,
	type ContentSlug
} from '#lib/domain/content-pages.ts';
import { isBlank } from '#lib/domain/account.ts';
import { onlyOwner, type Actor } from '#lib/server/actor.ts';
import type { TenantTx } from '#lib/server/db/index.ts';
import { contentPages, tenantSettings } from '#lib/server/db/schema/index.ts';

const tenant = sql`current_setting('app.tenant_id')::uuid`;

const hashOf = (body: string) => createHash('sha256').update(body).digest('hex');

async function storeSettingsOfPages(tx: TenantTx) {
	const [settings] = await tx
		.select({
			defaultLocale: tenantSettings.defaultLocale,
			email: tenantSettings.contactEmail,
			phone: tenantSettings.contactPhone,
			address: tenantSettings.contactAddress
		})
		.from(tenantSettings);
	return {
		defaultLocale: (settings?.defaultLocale ?? 'sv') as ContentLocale,
		contactDetails: !!(settings?.email || settings?.phone || settings?.address)
	};
}

/**
 * What a reader of this language sees: its own text, the store's language instead, the contact
 * details alone, or nothing.
 */
export type PageState = 'written' | 'fallback' | 'details' | 'missing';

/** Every page in every language, and the store's language. */
export async function pageOverview(tx: TenantTx) {
	const { defaultLocale, contactDetails } = await storeSettingsOfPages(tx);
	const rows = await tx
		.select({ slug: contentPages.slug, locale: contentPages.locale })
		.from(contentPages);
	const written = new Set(rows.map((row) => `${row.slug} ${row.locale}`));
	const state = (slug: ContentSlug, locale: ContentLocale): PageState =>
		written.has(`${slug} ${locale}`)
			? 'written'
			: written.has(`${slug} ${defaultLocale}`)
				? 'fallback'
				: slug === 'contact' && contactDetails
					? 'details'
					: 'missing';
	return {
		defaultLocale,
		pages: contentSlugs.map((slug) => ({
			slug,
			locales: contentLocales.map((locale) => ({ locale, state: state(slug, locale) }))
		}))
	};
}

const find = async (tx: TenantTx, slug: ContentSlug, locale: ContentLocale) => {
	const [row] = await tx
		.select({ body: contentPages.body })
		.from(contentPages)
		.where(and(eq(contentPages.slug, slug), eq(contentPages.locale, locale)));
	return row?.body ?? '';
};

/** One text to edit: empty if there is none. */
export async function pageText(tx: TenantTx, slug: ContentSlug, locale: ContentLocale) {
	const body = await find(tx, slug, locale);
	const { defaultLocale, pages } = await pageOverview(tx);
	const state = pages
		.find((page) => page.slug === slug)!
		.locales.find((each) => each.locale === locale)!.state;
	return { body, hash: hashOf(body), state, defaultLocale };
}

export type PageSave = { status: 'done' | 'changed' | 'empty' | 'marks' | 'too-long' };

type Target = { slug: ContentSlug; locale: ContentLocale; hash: string };

/** One change to the store's pages at a time, also to a page that is not there yet. */
const lockPages = (tx: TenantTx) =>
	tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('pages:' || ${tenant}::text, 0))`);

export async function savePage(
	tx: TenantTx,
	actor: Actor,
	target: Target,
	body: string
): Promise<PageSave> {
	onlyOwner(actor);
	if (isBlank(body)) return { status: 'empty' };
	if (marksIn(body).length) return { status: 'marks' };
	if (pageLength(body) > maxPageLength) return { status: 'too-long' };
	await lockPages(tx);
	const { slug, locale, hash } = target;
	const stored = await find(tx, slug, locale);
	// Sent twice: what is stored is already what was sent.
	if (stored === body) return { status: 'done' };
	if (hashOf(stored) !== hash) return { status: 'changed' };
	await tx
		.insert(contentPages)
		.values({ tenantId: tenant, slug, locale, body })
		.onConflictDoUpdate({
			target: [contentPages.tenantId, contentPages.slug, contentPages.locale],
			set: { body }
		});
	return { status: 'done' };
}

export async function removePage(tx: TenantTx, actor: Actor, target: Target): Promise<PageSave> {
	onlyOwner(actor);
	await lockPages(tx);
	const { slug, locale, hash } = target;
	const stored = await find(tx, slug, locale);
	if (!stored) return { status: 'done' };
	if (hashOf(stored) !== hash) return { status: 'changed' };
	await tx
		.delete(contentPages)
		.where(and(eq(contentPages.slug, slug), eq(contentPages.locale, locale)));
	return { status: 'done' };
}
