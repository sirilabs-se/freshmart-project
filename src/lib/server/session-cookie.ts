// The cookie that holds the session token. Its name says nothing about the platform, and without
// a Domain it stays on the one hostname.
import type { Cookies } from '@sveltejs/kit';

const name = 'session';

const options = (url: URL) =>
	({ path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:' }) as const;

export const sessionToken = (cookies: Cookies) => cookies.get(name);

/** Without `maxAge` the cookie ends with the browser. */
export function setSessionCookie(cookies: Cookies, url: URL, token: string, maxAge: number | null) {
	cookies.set(name, token, { ...options(url), ...(maxAge !== null && { maxAge }) });
}

export function clearSessionCookie(cookies: Cookies, url: URL) {
	cookies.delete(name, options(url));
}
