// The language choice in the footer: sets the cookie and goes back to the same page.
import { error, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { cookieMaxAge, cookieName, locales } from '#lib/paraglide/runtime.js';
import { sameSitePath } from '#lib/server/same-site-path.ts';
import type { RequestHandler } from './$types';

// Endpoints do not inherit the layout's setting.
export const trailingSlash = 'ignore';

// A missing or very long address goes to the start page; the language is still saved.
const choice = z.object({ locale: z.enum(locales), back: z.string().max(2000).catch('/') });

export const POST: RequestHandler = async ({ request, url, cookies }) => {
	const form = await request.formData();
	const input = choice.safeParse(Object.fromEntries(form));
	if (!input.success) error(400);

	// Readable by scripts: the browser reads the choice after the page has loaded.
	cookies.set(cookieName, input.data.locale, {
		path: '/',
		maxAge: cookieMaxAge,
		sameSite: 'lax',
		httpOnly: false,
		secure: url.protocol === 'https:'
	});
	redirect(303, sameSitePath(input.data.back, url));
};
