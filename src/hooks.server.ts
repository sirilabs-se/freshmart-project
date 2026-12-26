import type { RequestEvent } from '@sveltejs/kit';
import {
	sequence,
	type Handle,
	type HandleServerError,
	type ServerInit
} from '@sveltejs/kit/hooks';
import { building, dev } from '$app/env';
import {
	DATABASE_PLATFORM_URL,
	DEV_PAGES,
	EMAIL_FROM,
	EMAIL_PROVIDER,
	PLATFORM_DOMAIN,
	SMS_PROVIDER,
	SMS_TEST_RECIPIENTS,
	SMTP_URL
} from '$app/env/private';
import { chosenLocale, strategyName } from '#lib/locale.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	baseLocale,
	defineCustomServerStrategy,
	getTextDirection,
	type Locale
} from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { limitBody } from '#lib/server/body-limit.ts';
import { adminResponse } from '#lib/server/admin-access.ts';
import { findSession as findPlatformSession } from '#lib/server/modules/platform/index.ts';
import { toPlatformSignIn } from '#lib/server/platform-access.ts';
import { findSession } from '#lib/server/modules/accounts/index.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	clearSessionCookie,
	platformSessionToken,
	sessionToken,
	setSessionCookie
} from '#lib/server/session-cookie.ts';
import { describeError } from '#lib/server/error-log.ts';
import { withoutEndSlash } from '#lib/server/same-site-path.ts';
import { startOutbox } from '#lib/server/notifications/index.ts';
import {
	findStore,
	hostPlace,
	isPlatformName,
	mainHostname,
	normalizeHostname
} from '#lib/server/modules/tenancy/index.ts';
import { startNightlyJob } from '#lib/server/jobs/start.ts';
import plainPageTemplate from './plain-page.html?raw';

/** True if the route is `prefix` or below it. */
const under = (routeId: string | null, prefix: string) =>
	routeId === prefix || !!routeId?.startsWith(`${prefix}/`);

/** The store's default language, by request. Not set outside a store. */
const storeLocales = new WeakMap<Request, Locale>();

defineCustomServerStrategy(strategyName, {
	getLocale: (request) =>
		request && (chosenLocale(request.headers.get('cookie')) ?? storeLocales.get(request))
});

type Text = (inputs: Record<string, never>, options: { locale: Locale }) => string;

/**
 * A page that names nobody: no store, no platform. Sent by handle itself, because error() in
 * handle drops headers.
 */
function plainPage(
	event: RequestEvent,
	kind: 'not-found' | 'closed' | 'too-large' | 'picture-too-large'
): Response {
	const locale =
		chosenLocale(event.request.headers.get('cookie')) ??
		storeLocales.get(event.request) ??
		baseLocale;
	const [status, title, text] = {
		'not-found': [404, m.not_found_title, m.not_found_text],
		closed: [503, m.store_closed_title, m.store_closed_text],
		'too-large': [413, m.too_large_title, m.too_large_text],
		'picture-too-large': [413, m.too_large_title, m.admin_product_error_picture_too_big]
	}[kind] as [number, Text, Text];
	const html = plainPageTemplate
		.replace('%lang%', locale)
		.replaceAll('%title%', title({}, { locale }))
		.replace('%text%', text({}, { locale }));
	return new Response(html, {
		status,
		headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
	});
}

/** Decides from the hostname which store, if any, the request belongs to. */
const handleStore: Handle = async ({ event, resolve }) => {
	const routeId = event.route.id;
	// The development pages need no store and no database. They hold sign-in links, so a store's own
	// domain, which others may reach, never serves them.
	if (DEV_PAGES && under(routeId, '/dev')) {
		return isPlatformName(event.url.hostname, PLATFORM_DOMAIN)
			? resolve(event)
			: plainPage(event, 'not-found');
	}

	const place = hostPlace(event.url.hostname, PLATFORM_DOMAIN);
	if (place.kind === 'platform-admin') {
		// English, unless the browser has another choice saved.
		storeLocales.set(event.request, 'en');
		if (event.url.pathname === '/')
			return new Response(null, { status: 307, headers: { location: '/platform' } });
		return under(routeId, '/platform') ? resolve(event) : plainPage(event, 'not-found');
	}

	const store = await findStore(event.url.hostname, PLATFORM_DOMAIN);
	if (!store) return plainPage(event, 'not-found');
	storeLocales.set(event.request, store.defaultLocale);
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

	// Shop routes ignore a slash at the end, so that the store is found first.
	const address = withoutEndSlash(event.url);
	if (address) return new Response(null, { status: 308, headers: { location: address } });

	const { id, slug, name, defaultLocale } = store;
	// Links in emails use this name, whatever the request came with.
	const linkHostname = mainHostname(store.primaryHostname, slug, PLATFORM_DOMAIN);
	event.locals.store = { id, slug, name, defaultLocale, mainHostname: linkHostname };
	return resolve(event);
};

/** Looks up the session of the cookie inside the request's store. */
const handleSession: Handle = async ({ event, resolve }) => {
	const store = event.locals.store;
	const token = sessionToken(event.cookies);
	// A picture is the same for everyone, and is kept by shared caches.
	if (!store || !token || under(event.route.id, '/media')) return resolve(event);

	const session = await withTenant(store.id, (tx) => findSession(tx, token, new Date()));
	if (!session) clearSessionCookie(event.cookies, event.url);
	else {
		event.locals.account = { id: session.accountId, role: session.role };
		if (session.renewedFor) setSessionCookie(event.cookies, event.url, token, session.renewedFor);
	}
	return resolve(event);
};

/**
 * `/platform` is for platform admins, on their own hostname, and no cache or search engine keeps
 * it. Without a session every route but the sign-in leads there. Each load function and action
 * also asks for the admin itself.
 */
const handlePlatform: Handle = async ({ event, resolve }) => {
	if (!under(event.route.id, '/platform')) return resolve(event);
	const token = platformSessionToken(event.cookies);
	const admin = token ? await findPlatformSession(token, new Date()) : null;
	if (admin) event.locals.platformAdmin = admin;
	const response =
		admin || event.route.id === '/platform/login'
			? await resolve(event)
			: toPlatformSignIn(event.request);
	response.headers.set('cache-control', 'no-store');
	response.headers.set('x-robots-tag', 'noindex');
	return response;
};

/** The private link's page tells no one its address, also when the answer is "not found". */
const handleOrderPage: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	if (under(event.route.id, '/(shop)/o/[token]')) {
		response.headers.set('cache-control', 'no-store');
		response.headers.set('x-robots-tag', 'noindex');
		response.headers.set('referrer-policy', 'strict-origin');
	}
	return response;
};

/** A signed-in page names its customer and where they live: no shared cache may keep it. */
const handlePrivate: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	const already = response.headers.get('cache-control')?.includes('no-store');
	if (event.locals.account && !already) response.headers.set('cache-control', 'private, no-store');
	return response;
};

/** `/admin` is for this store's staff and owners, and no cache or search engine keeps it. */
const handleAdmin: Handle = async ({ event, resolve }) => {
	if (!under(event.route.id, '/admin')) return resolve(event);
	const response = await adminResponse(event, resolve, (request) => {
		const locale = storeLocales.get(event.request);
		if (locale) storeLocales.set(request, locale);
	});
	response.headers.set('cache-control', 'no-store');
	response.headers.set('x-robots-tag', 'noindex');
	return response;
};

const handleParaglide: Handle = async ({ event, resolve }) => {
	const response = await paraglideMiddleware(event.request, ({ request, locale }) => {
		return resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace('%paraglide.lang%', locale)
						.replace('%paraglide.dir%', getTextDirection(locale))
						.replace('%app.default-locale%', storeLocales.get(event.request) ?? baseLocale)
			}
		);
	});
	// The language depends on the cookie.
	response.headers.append('vary', 'Cookie');
	return response;
};

/** A body that is too long is refused before anything else is done with it. */
const handleBody = limitBody(async (event, upload) => {
	// This comes before the store is looked up, and the page is in the store's language.
	const store = await findStore(event.url.hostname, PLATFORM_DOMAIN).catch(() => null);
	if (store) storeLocales.set(event.request, store.defaultLocale);
	return plainPage(
		event,
		upload && event.route.id !== '/admin/products/import' ? 'picture-too-large' : 'too-large'
	);
});

export const handle = sequence(
	handleBody,
	handleStore,
	handleSession,
	handlePlatform,
	handlePrivate,
	handleOrderPage,
	handleAdmin,
	handleParaglide
);

/**
 * Without this hook SvelteKit writes the whole error, which can hold emails, hashes and tokens.
 * The route is named, never the address: its query can hold a token.
 */
export const handleError: HandleServerError = ({ kind, error, event }) => {
	// Anything else, such as a page that is not there, is part of serving the shop.
	if (kind !== 'unknown') return;
	console.error(
		`${event.request.method} ${event.route.id ?? '(no route)'}: ${describeError(error)}`
	);
};

/** Starts the notification worker and the nightly job with the app, never during the build. */
export const init: ServerInit = () => {
	if (building) return;
	startOutbox({
		databaseUrl: DATABASE_PLATFORM_URL,
		provider: EMAIL_PROVIDER,
		smtpUrl: SMTP_URL,
		from: EMAIL_FROM,
		smsProvider: SMS_PROVIDER,
		smsRecipients: SMS_TEST_RECIPIENTS,
		dev
	});
	startNightlyJob({ platformDomain: PLATFORM_DOMAIN, dev });
};
