// The names of the content pages and their languages in the admin.
import type { ContentLocale, ContentSlug } from '#lib/domain/content-pages.ts';
import { m } from '#lib/paraglide/messages.js';

export const pageName: Record<ContentSlug, () => string> = {
	terms: m.page_terms,
	privacy: m.page_privacy,
	delivery: m.page_delivery,
	returns: m.page_returns,
	contact: m.page_contact
};

export const languageName: Record<ContentLocale, () => string> = {
	sv: m.language_sv,
	en: m.language_en
};
