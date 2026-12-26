// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** The store of the request's hostname. Not set on platform admin or the /dev pages. */
			store?: {
				id: string;
				slug: string;
				name: string;
				defaultLocale: 'sv' | 'en';
				/** The hostname to use in links sent to customers. */
				mainHostname: string;
			};
			/** Set on platform admin when the request has a session there. */
			platformAdmin?: { adminId: string };
			/** Set when the request has a session of this store. */
			account?: {
				id: string;
				role: 'customer' | 'staff' | 'owner';
			};
		}
		interface PageData {
			/** Set on pages with a list of products. */
			list?: { query: { q?: string } };
			/** Set by a page with a description of its own. */
			description?: string;
			/** Set by the pages for signing in, which have a header of their own. */
			authPage?:
				'sign-in' | 'register' | 'verify-email' | 'forgot-password' | 'reset-password' | 'invite';
		}
		interface PageState {
			/** This step of the history was made by the price slider. */
			priceSlider?: boolean;
		}
		// interface Platform {}
	}
}

export {};
