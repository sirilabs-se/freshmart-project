// The preview while the text is typed: made by the same code as the shop's page.
import { error, json } from '@sveltejs/kit';
import { maxPageLength, pageLength } from '#lib/domain/content-pages.ts';
import { renderMarkdown } from '#lib/server/markdown.ts';
import { bodyOf } from '#lib/server/page-editor.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	requireOwner(event);
	const body = bodyOf(await event.request.formData());
	const html = pageLength(body) > maxPageLength ? '' : renderMarkdown(body);
	return json({ html }, { headers: { 'cache-control': 'no-store' } });
};

/** Any other method asks for the role too. */
export const fallback: RequestHandler = (event) => {
	requireOwner(event);
	error(405);
};
