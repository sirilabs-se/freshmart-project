// Every load function and form action of the account pages asks this itself: a check in a layout
// does not protect the actions.
import { redirect, type RequestEvent } from '@sveltejs/kit';

/** The signed-in account. A visitor without one is sent to sign in, and back afterwards. */
export function requireAccount({ locals, url, request }: RequestEvent) {
	const store = locals.store;
	if (locals.account && store) return { ...locals.account, storeId: store.id };
	// After a form, only the page: its query names the action.
	const back = request.method === 'GET' ? url.pathname + url.search : url.pathname;
	redirect(303, `/login?next=${encodeURIComponent(back)}`);
}

/** The account pages are for one person only. */
export const privateHeaders = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
