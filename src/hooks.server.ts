import type { RequestEvent } from '@sveltejs/kit';
import { sequence, type Handle } from '@sveltejs/kit/hooks';
import { DEV_PAGES, PLATFORM_DOMAIN } from '$app/env/private';
import { m } from '#lib/paraglide/messages.js';
import { extractLocaleFromRequest, getTextDirection } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { findStore, hostPlace, normalizeHostname } from '#lib/server/modules/tenancy/index.ts';
import plainPageTemplate from './plain-page.html?raw';

/** True if the route is `prefix` or below it. */
const under = (routeId: string | null, prefix: string) =>
	routeId === prefix || !!routeId?.startsWith(`${prefix}/`);

/**
 * A page that names nobody: no store, no platform. Sent by handle itself, because error() in
 * handle drops headers.
 */
function plainPage(event: RequestEvent, kind: 'not-found' | 'closed'): Response {
	const locale = extractLocaleFromRequest(event.request);
	const [status, title, text] =
		kind === 'not-found'
			? [404, m.not_found_title({}, { locale }), m.not_found_text({}, { locale })]
			: [503, m.store_closed_title({}, { locale }), m.store_closed_text({}, { locale })];
	const html = plainPageTemplate
		.replace('%lang%', locale)
		.replaceAll('%title%', title)
		.replace('%text%', text);
	return new Response(html, {
		status,
		headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
	});
}

/** Decides from the hostname which store, if any, the request belongs to. */
const handleStore: Handle = async ({ event, resolve }) => {
	const routeId = event.route.id;
	// The sample stores come in task 1.3; until then the development pages work everywhere.
	if (DEV_PAGES && under(routeId, '/dev')) return resolve(event);

	const place = hostPlace(event.url.hostname, PLATFORM_DOMAIN);
	if (place.kind === 'platform-admin') {
		if (event.url.pathname === '/')
			return new Response(null, { status: 307, headers: { location: '/platform' } });
		return under(routeId, '/platform') ? resolve(event) : plainPage(event, 'not-found');
	}

	const store = await findStore(event.url.hostname, PLATFORM_DOMAIN);
	if (!store) return plainPage(event, 'not-found');
	if (store.status === 'suspended') return plainPage(event, 'closed');

	if (store.primaryHostname && store.primaryHostname !== normalizeHostname(event.url.hostname)) {
		const target = new URL(event.url);
		target.hostname = store.primaryHostname;
		return new Response(null, {
			status: 308,
			headers: { location: target.href, 'cache-control': 'max-age=3600' }
		});
	}

	if (under(routeId, '/platform')) return plainPage(event, 'not-found');

	const { id, slug, name, defaultLocale } = store;
	event.locals.store = { id, slug, name, defaultLocale };
	return resolve(event);
};

const handleParaglide: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request, locale }) => {
		return resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace('%paraglide.lang%', locale)
						.replace('%paraglide.dir%', getTextDirection(locale))
			}
		);
	});

export const handle = sequence(handleStore, handleParaglide);
