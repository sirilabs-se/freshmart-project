// The cart for the browser, and every change to it. A form sent without JavaScript comes back to
// the page it was on.
import { error, json, redirect } from '@sveltejs/kit';
import { cartForm, uuidOrNull } from '#lib/server/account-input.ts';
import {
	cartToken,
	clearCartCookie,
	noteCartProblem,
	noteCode,
	setCartCookie
} from '#lib/server/cart-cookie.ts';
import { cartView, currentCart } from '#lib/server/cart.ts';
import { changeCart, type Change } from '#lib/server/modules/ordering/index.ts';
import { again } from '#lib/server/order-actions.ts';
import { sameSitePath } from '#lib/server/same-site-path.ts';
import type { RequestHandler } from './$types';

// Endpoints do not inherit the layout's setting.
export const trailingSlash = 'ignore';

const headers = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const done = ['added', 'changed', 'removed', 'cleared'];
const ofProduct = ['add', 'less', 'remove'];

export const GET: RequestHandler = async (event) => {
	if (!event.locals.store) error(404);
	return json({ cart: await currentCart(event) }, { headers });
};

export const POST: RequestHandler = async (event) => {
	const { locals, cookies, url, request, getClientAddress } = event;
	if (!locals.store) error(404);
	const sent = await request.formData();
	const form = cartForm.safeParse(Object.fromEntries(sent));
	if (!form.success) error(400, 'Bad request');
	const { change, product, code, back } = form.data;
	// Only the script: without it the form goes to the cart page.
	if (change === 'again') {
		const result = await again(event, sent);
		const cart = result ? cartView(result.cart, Date.now()) : await currentCart(event);
		return json({ again: result?.again ?? null, cart }, { headers });
	}
	const productId = uuidOrNull(product);
	if (ofProduct.includes(change) && !productId) error(400, 'Bad request');
	const wanted: Change =
		change === 'code'
			? { kind: change, code }
			: change === 'clear' || change === 'uncode'
				? { kind: change }
				: { kind: change, productId: productId! };

	const result = await changeCart(
		{
			storeId: locals.store.id,
			ip: getClientAddress(),
			now: new Date(),
			accountId: locals.account?.id ?? null,
			token: cartToken(cookies)
		},
		wanted
	);
	// Taken after the change: a page that was read while it was being saved has an earlier one.
	const readAt = Date.now();
	if (result.forgetToken) clearCartCookie(cookies, url);
	if (result.keepToken) setCartCookie(cookies, url, result.keepToken);

	const { outcome, name, quantity } = result;
	if (request.headers.get('accept') === 'application/json') {
		return json({ outcome, name, quantity, cart: cartView(result.cart, readAt) }, { headers });
	}
	// The cart page shows what became of a code, at its field.
	if (change === 'code' || change === 'uncode') noteCode(cookies, url, outcome, code);
	else if (!done.includes(outcome)) noteCartProblem(cookies, url, outcome);
	redirect(303, sameSitePath(back || '/cart', url));
};
