import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { textField } from '#lib/server/admin-form.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { renderMarkdown } from '#lib/server/markdown.ts';
import {
	pageText,
	removePage,
	savePage,
	storeSettings
} from '#lib/server/modules/tenancy/index.ts';
import { pageDraft } from '#lib/server/page-drafts.ts';
import { bodyOf, pageParams } from '#lib/server/page-editor.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	const { slug, locale } = pageParams(event.params);
	const { text, settings } = await withTenant(storeId, async (tx) => ({
		text: await pageText(tx, slug, locale),
		settings: await storeSettings(tx)
	}));
	const removed = event.url.searchParams.has('removed');
	// A page with no text of its own opens with a draft, but not right after its text was removed.
	const draft = text.body || removed ? null : pageDraft(slug, locale, event.locals.store!.name);
	const shown = draft ?? text.body;
	return {
		slug,
		locale,
		...text,
		draft,
		html: renderMarkdown(shown),
		// What the preview needs to look like the shop.
		look: {
			brandColor: settings?.brandColor ?? null,
			accentColor: settings?.accentColor ?? null,
			contactEmail: settings?.contactEmail ?? null,
			contactPhone: settings?.contactPhone ?? null,
			contactAddress: settings?.contactAddress ?? null
		},
		saved: event.url.searchParams.has('saved'),
		removed
	};
};

async function read(event: RequestEvent) {
	const owner = requireOwner(event);
	const { slug, locale } = pageParams(event.params);
	const data = await event.request.formData();
	const body = bodyOf(data);
	const hash = textField.parse(data.get('hash'));
	return { owner, storeId: owner.storeId, target: { slug, locale, hash }, body };
}

const address = (slug: string, locale: string) => `/admin/settings/pages/${slug}/${locale}`;

export const actions: Actions = {
	save: async (event) => {
		const { owner, storeId, target, body } = await read(event);
		const { status } = await withTenant(storeId, (tx) => savePage(tx, owner, target, body));
		if (status === 'done') redirect(303, `${address(target.slug, target.locale)}?saved`);
		return fail(status === 'changed' ? 409 : 400, {
			body,
			hash: target.hash,
			problem: status,
			html: renderMarkdown(body)
		});
	},
	// Without JavaScript: shows the text and saves nothing.
	preview: async (event) => {
		const { target, body } = await read(event);
		return { body, hash: target.hash, problem: null, html: renderMarkdown(body) };
	},
	remove: async (event) => {
		const { owner, storeId, target } = await read(event);
		const { status } = await withTenant(storeId, (tx) => removePage(tx, owner, target));
		if (status === 'done') redirect(303, `${address(target.slug, target.locale)}?removed`);
		const current = await withTenant(storeId, (tx) => pageText(tx, target.slug, target.locale));
		return fail(409, {
			body: current.body,
			hash: target.hash,
			problem: status,
			html: renderMarkdown(current.body)
		});
	}
};
