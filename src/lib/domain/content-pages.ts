/** The pages every store can write its own text for. */
export const contentSlugs = ['terms', 'privacy', 'delivery', 'returns', 'contact'] as const;
export type ContentSlug = (typeof contentSlugs)[number];

export const isContentSlug = (value: string): value is ContentSlug =>
	(contentSlugs as readonly string[]).includes(value);
