import type { ContentSlug } from '#lib/domain/content-pages.ts';
import { m } from '#lib/paraglide/messages.js';

const titles: Record<ContentSlug, () => string> = {
	terms: () => m.page_terms(),
	privacy: () => m.page_privacy(),
	delivery: () => m.page_delivery(),
	returns: () => m.page_returns(),
	contact: () => m.page_contact()
};

export const pageTitle = (slug: ContentSlug): string => titles[slug]();
