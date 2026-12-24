// What the sign-in flows need to know about a request.
import { error, type RequestEvent } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { Visit } from '#lib/server/modules/accounts/index.ts';

export function visitOf({ locals, url, getClientAddress }: RequestEvent): Visit {
	const store = locals.store;
	if (!store) error(404);
	const origin = new URL(url.origin);
	origin.hostname = store.mainHostname;
	return {
		storeId: store.id,
		origin: origin.origin,
		locale: getLocale(),
		ip: getClientAddress(),
		now: new Date()
	};
}

/** How long to wait, in whole minutes and at least one. */
export const minutesUntil = (moment: Date, now: Date) =>
	Math.max(1, Math.ceil((moment.getTime() - now.getTime()) / 60_000));
