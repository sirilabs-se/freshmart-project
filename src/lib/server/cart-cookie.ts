// The cookie that holds a guest's cart token, like the session cookie: a neutral name and no
// Domain. And a short note of why a change sent without JavaScript was not made.
import type { Cookies } from '@sveltejs/kit';
import { guestCartLifeMs } from '#lib/domain/cart.ts';

const name = 'cart';
const noteName = 'cart_note';

const options = (url: URL) =>
	({ path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:' }) as const;

export const cartToken = (cookies: Cookies) => cookies.get(name) ?? null;

export function setCartCookie(cookies: Cookies, url: URL, token: string) {
	cookies.set(name, token, { ...options(url), maxAge: guestCartLifeMs / 1000 });
}

export function clearCartCookie(cookies: Cookies, url: URL) {
	cookies.delete(name, options(url));
}

export function noteCartProblem(cookies: Cookies, url: URL, problem: string) {
	cookies.set(noteName, problem, { ...options(url), maxAge: 60 });
}

/** The noted problem, once. */
export function takeCartNote(cookies: Cookies, url: URL) {
	const note = cookies.get(noteName) ?? null;
	if (note !== null) cookies.delete(noteName, options(url));
	return note;
}
