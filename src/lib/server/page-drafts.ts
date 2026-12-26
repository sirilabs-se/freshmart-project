// A text to start from for a page a store has not written, in the page's language. A proposal,
// not legal advice. It is not stored, so nothing is public until the owner saves.
import type { ContentLocale, ContentSlug } from '#lib/domain/content-pages.ts';
import { m } from '#lib/paraglide/messages.js';

const drafts = {
	terms: m.draft_terms,
	privacy: m.draft_privacy,
	delivery: m.draft_delivery,
	returns: m.draft_returns,
	contact: m.draft_contact
} as const;

export const pageDraft = (slug: ContentSlug, locale: ContentLocale, store: string) =>
	drafts[slug]({ store }, { locale });
