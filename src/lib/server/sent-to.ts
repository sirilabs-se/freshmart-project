// The address a link was just sent to, for the "check your email" page: in a short-lived cookie
// of the visitor's own, so that it is in no address or log.
import type { Cookies } from '@sveltejs/kit';

const name = 'sent_to';
/** Each page that sends a link has a cookie of its own. */
type Page = '/verify-email' | '/forgot-password';

export const sentTo = (cookies: Cookies) => cookies.get(name) ?? null;

export function rememberSentTo(cookies: Cookies, url: URL, email: string, path: Page) {
	cookies.set(name, email, {
		path,
		maxAge: 60 * 60,
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:'
	});
}

export function forgetSentTo(cookies: Cookies, url: URL, path: Page) {
	cookies.delete(name, { path, secure: url.protocol === 'https:' });
}
