import { redirect } from '@sveltejs/kit';
import { PLATFORM_DOMAIN } from '$app/env/private';
import { getLocale } from '#lib/paraglide/runtime.js';
import { signOut, stores } from '#lib/server/modules/platform/index.ts';
import { mainHostname } from '#lib/server/modules/tenancy/index.ts';
import { requirePlatformAdmin } from '#lib/server/platform-access.ts';
import { clearPlatformSessionCookie, platformSessionToken } from '#lib/server/session-cookie.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const admin = requirePlatformAdmin(event);
	const { url } = event;
	const search = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
	const rows = await stores(admin, {
		search,
		locale: getLocale(),
		addressOf: (primary, slug) => mainHostname(primary, slug, PLATFORM_DOMAIN),
		now: new Date()
	});
	// A store is reached as this page was: the same protocol and, in development, port.
	const port = url.port ? `:${url.port}` : '';
	return {
		search,
		stores: rows.map((store) => ({
			...store,
			href: `${url.protocol}//${store.address}${port}/`
		}))
	};
};

export const actions: Actions = {
	signOut: async (event) => {
		requirePlatformAdmin(event);
		const token = platformSessionToken(event.cookies);
		if (token) await signOut(token);
		clearPlatformSessionCookie(event.cookies, event.url);
		redirect(303, '/platform/login');
	}
};
