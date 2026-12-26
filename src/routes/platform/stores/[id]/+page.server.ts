import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { PLATFORM_DOMAIN } from '$app/env/private';
import { formatDate, formatExactTime } from '#lib/domain/format-date.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { emailForm, normalizedEmail, uuidOrNull } from '#lib/server/account-input.ts';
import { ownerState } from '#lib/server/modules/accounts/index.ts';
import { store, type PlatformAdmin } from '#lib/server/modules/platform/index.ts';
import { mainHostname } from '#lib/server/modules/tenancy/index.ts';
import { requirePlatformAdmin } from '#lib/server/platform-access.ts';
import { sendOwnerInvite } from '#lib/server/platform-invite.ts';
import { minutesUntil } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

async function find(admin: PlatformAdmin, { params }: RequestEvent) {
	const id = uuidOrNull(params.id ?? '');
	const found =
		id && (await store(admin, id, (primary, slug) => mainHostname(primary, slug, PLATFORM_DOMAIN)));
	if (!found) error(404);
	return found;
}

export const load: PageServerLoad = async (event) => {
	const admin = requirePlatformAdmin(event);
	const found = await find(admin, event);
	const { url } = event;
	const owner = await ownerState(admin, found.id, new Date());
	const port = url.port ? `:${url.port}` : '';
	const sent = url.searchParams.get('invite');
	return {
		store: {
			id: found.id,
			name: found.name,
			address: found.address,
			status: found.status,
			href: `${url.protocol}//${found.address}${port}/`
		},
		owner: owner.hasOwner
			? { hasOwner: true as const }
			: {
					hasOwner: false as const,
					invite: owner.invite && {
						email: owner.invite.email,
						works: owner.invite.works,
						sent: formatExactTime(owner.invite.sentAt, getLocale()),
						until: formatDate(owner.invite.expiresAt, getLocale())
					}
				},
		sent: sent === 'sent' ? ('sent' as const) : sent === 'failed' ? ('failed' as const) : null
	};
};

/** `from` is the form that was sent, where a problem is shown. */
async function send(
	event: RequestEvent,
	admin: PlatformAdmin,
	email: string,
	from: 'invite' | 'again'
) {
	const found = await find(admin, event);
	const result = await sendOwnerInvite(event, admin, found, email);
	if (result.status === 'done') redirect(303, `/platform/stores/${found.id}?invite=sent`);
	if (result.status === 'too-many')
		return fail(429, {
			from,
			email,
			problem: result.status,
			minutes: minutesUntil(result.retryAt, new Date())
		});
	return fail(400, { from, email, problem: result.status });
}

export const actions: Actions = {
	invite: async (event) => {
		const admin = requirePlatformAdmin(event);
		const input = emailForm.parse(Object.fromEntries(await event.request.formData()));
		const email = normalizedEmail(input.email);
		if (!email)
			return fail(400, {
				email: input.email,
				emailProblem: input.email.trim() ? ('invalid' as const) : ('empty' as const)
			});
		return send(event, admin, email, 'invite');
	},
	// To the address that was invited last, as the server knows it.
	again: async (event) => {
		const admin = requirePlatformAdmin(event);
		const found = await find(admin, event);
		const owner = await ownerState(admin, found.id, new Date());
		if (owner.hasOwner) return fail(400, { problem: 'has-owner' as const });
		if (!owner.invite) redirect(303, `/platform/stores/${found.id}`);
		return send(event, admin, owner.invite.email, 'again');
	}
};
