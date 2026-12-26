// What the page editor and its preview share. Each asks for the owner itself.
import { error } from '@sveltejs/kit';
import { isContentLocale, isContentSlug } from '#lib/domain/content-pages.ts';

export function pageParams(params: Partial<Record<string, string>>) {
	const { slug = '', locale = '' } = params;
	if (!isContentSlug(slug) || !isContentLocale(locale)) error(404);
	return { slug, locale };
}

/** A textarea is sent with CRLF, which would count each line break twice. No NUL: the database
 * takes none. */
export const bodyOf = (data: FormData) => {
	const body = data.get('body');
	return typeof body === 'string' ? body.replaceAll('\u0000', '').replaceAll('\r\n', '\n') : '';
};
