/** The pages every store can write its own text for. */
export const contentSlugs = ['terms', 'privacy', 'delivery', 'returns', 'contact'] as const;
export type ContentSlug = (typeof contentSlugs)[number];

/** The most characters a page's text may have, as the database counts them. */
export const maxPageLength = 50_000;
export const pageLength = (text: string) => [...text].length;

export const contentLocales = ['sv', 'en'] as const;
export type ContentLocale = (typeof contentLocales)[number];
export const isContentLocale = (value: string): value is ContentLocale =>
	(contentLocales as readonly string[]).includes(value);

export const isContentSlug = (value: string): value is ContentSlug =>
	(contentSlugs as readonly string[]).includes(value);
