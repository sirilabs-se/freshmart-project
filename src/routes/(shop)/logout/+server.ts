// Sign out: deletes the session and its cookie. A POST, so that no link can do it.
import { redirect } from '@sveltejs/kit';
import { clearCartCookie } from '#lib/server/cart-cookie.ts';
import { signOut } from '#lib/server/modules/accounts/index.ts';
import { clearSessionCookie, sessionToken } from '#lib/server/session-cookie.ts';
import type { RequestHandler } from './$types';

// Endpoints do not inherit the layout's setting.
export const trailingSlash = 'ignore';

export const POST: RequestHandler = async ({ locals, url, cookies }) => {
	const token = sessionToken(cookies);
	if (locals.store && token) await signOut(locals.store.id, token);
	clearSessionCookie(cookies, url);
	// The account's cart stays with the account, and the browser starts empty.
	clearCartCookie(cookies, url);
	redirect(303, '/');
};
