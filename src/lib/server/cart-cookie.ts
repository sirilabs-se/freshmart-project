// The cookie that holds a guest's cart token, like the session cookie: a neutral name and no
// Domain. And short notes of what became of a change sent without JavaScript.
import type { Cookies } from '@sveltejs/kit';
import { guestCartLifeMs } from '#lib/domain/retention.ts';

const name = 'cart';
const noteName = 'cart_note';
const codeNoteName = 'code_note';
/** As much of what was typed as is kept, so that the cookie stays small. */
const mostKept = 60;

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

/** What became of adding or removing a promo code, with what was typed. */
export function noteCode(cookies: Cookies, url: URL, outcome: string, typed: string) {
	// By characters, so that none is cut in half.
	const kept = Array.from(typed).slice(0, mostKept).join('');
	const value = JSON.stringify([outcome, kept]);
	cookies.set(codeNoteName, value, { ...options(url), maxAge: 60 });
}

/** The note about a code, once. Its content is the browser's word: check it. */
export function takeCodeNote(cookies: Cookies, url: URL): unknown {
	const note = cookies.get(codeNoteName);
	if (note === undefined) return null;
	cookies.delete(codeNoteName, options(url));
	try {
		return JSON.parse(note);
	} catch {
		return null;
	}
}
