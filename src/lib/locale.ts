// The language of a request or page: the visitor's choice in the cookie, otherwise the store's
// default language. Used by the Paraglide strategy on the server and in the browser.
import { cookieName, toLocale, type Locale } from '#lib/paraglide/runtime.js';

/** The name of our Paraglide strategy (vite.config.ts and the `messages` script). */
export const strategyName = 'custom-store';

/** The language chosen with the cookie, from a `Cookie` header or `document.cookie`. */
export function chosenLocale(cookies: string | null | undefined): Locale | undefined {
	const prefix = `${cookieName}=`;
	const found = cookies
		?.split(';')
		.map((cookie) => cookie.trim())
		.find((cookie) => cookie.startsWith(prefix));
	return toLocale(found?.slice(prefix.length));
}
