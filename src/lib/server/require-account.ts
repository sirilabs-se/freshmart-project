// Every load function and form action of the account and admin pages asks one of these itself: a
// check in a layout does not protect the actions.
import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { m } from '#lib/paraglide/messages.js';

/** Where a visitor is sent to sign in, to come back afterwards. */
export function signInAddress(url: URL, method: string): string {
	// After a form, only the page: its query names the action.
	const back = method === 'GET' ? url.pathname + url.search : url.pathname;
	return `/login?next=${encodeURIComponent(back)}`;
}

/** The signed-in account. A visitor without one is sent to sign in, and back afterwards. */
export function requireAccount({ locals, url, request }: RequestEvent) {
	const store = locals.store;
	if (locals.account && store) return { ...locals.account, storeId: store.id };
	redirect(303, signInAddress(url, request.method));
}

/** The signed-in staff member or owner of this store. A customer is refused. */
export function requireStaff(event: RequestEvent) {
	const account = requireAccount(event);
	if (account.role === 'customer') error(403, m.denied_title());
	return { ...account, role: account.role };
}

export function requireOwner(event: RequestEvent) {
	const account = requireStaff(event);
	if (account.role !== 'owner') error(403, m.denied_title());
	return { ...account, role: account.role };
}

/** The account pages are for one person only. */
export const privateHeaders = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
