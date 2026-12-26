import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { PLATFORM_DOMAIN } from '$app/env/private';
import { readStore } from '#lib/domain/store-form.ts';
import { normalizedEmail, uuidOrNull } from '#lib/server/account-input.ts';
import { createStore, store } from '#lib/server/modules/platform/index.ts';
import { mainHostname } from '#lib/server/modules/tenancy/index.ts';
import { requirePlatformAdmin } from '#lib/server/platform-access.ts';
import { sendOwnerInvite } from '#lib/server/platform-invite.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requirePlatformAdmin(event);
	// The id of the store this form makes, so that sending it twice makes one.
	return { id: crypto.randomUUID(), domain: PLATFORM_DOMAIN };
};

const text = z.string().catch('');
const newStoreForm = z.object({
	id: text,
	name: text,
	slug: text,
	locale: z.enum(['sv', 'en']).catch('sv'),
	email: text
});

export const actions: Actions = {
	default: async (event) => {
		const admin = requirePlatformAdmin(event);
		const input = newStoreForm.parse(Object.fromEntries(await event.request.formData()));
		const id = uuidOrNull(input.id) ?? crypto.randomUUID();
		const { fields, problems } = readStore(input);
		const email = normalizedEmail(input.email);
		const values = {
			id,
			name: input.name,
			slug: problems.slug ? fields.slug : input.slug,
			locale: input.locale,
			email: input.email
		};
		const emailProblem = email
			? undefined
			: input.email.trim()
				? ('invalid' as const)
				: ('empty' as const);
		if (email === null || Object.keys(problems).length)
			return fail(400, { values, problems, emailProblem });

		const { status } = await createStore(admin, { id, ...fields, locale: input.locale });
		if (status === 'slug-taken')
			return fail(400, {
				values: { ...values, slug: fields.slug },
				problems: { slug: status },
				emailProblem
			});
		// Sent twice: the first one sends the invite.
		if (status === 'already') redirect(303, `/platform/stores/${id}`);

		const made = await store(admin, id, (primary, slug) =>
			mainHostname(primary, slug, PLATFORM_DOMAIN)
		);
		const invite = made && (await sendOwnerInvite(event, admin, made, email));
		redirect(303, `/platform/stores/${id}?invite=${invite?.status === 'done' ? 'sent' : 'failed'}`);
	}
};
