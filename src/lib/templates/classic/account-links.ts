// The account pages, for the header's menu and the navigation beside them.
import { resolve } from '$app/paths';
import { m } from '#lib/paraglide/messages.js';

/** `route` tells which page is shown: on the server, `href` is relative to the current one. */
export const accountLinks = () => [
	{
		route: '/(shop)/account/profile',
		href: resolve('/(shop)/account/profile'),
		label: m.profile()
	},
	{
		route: '/(shop)/account/orders',
		href: resolve('/(shop)/account/orders'),
		label: m.orders()
	},
	{
		route: '/(shop)/account/addresses',
		href: resolve('/(shop)/account/addresses'),
		label: m.addresses()
	}
];
