// What the order pages and the cart do with orders: cancel and order again.
import { error, type RequestEvent } from '@sveltejs/kit';
import { againForm, productIds } from './account-input.ts';
import { cartToken, clearCartCookie } from './cart-cookie.ts';
import { cancelOrder, orderAgain } from './modules/ordering/index.ts';
import type { Cancelling } from './modules/ordering/index.ts';

/** Cancels, and answers what the page says about it. Another's order is not there. */
export async function cancel({ locals }: RequestEvent, which: Cancelling, number: string) {
	const viewer = locals.account?.id ?? null;
	const outcome = await cancelOrder(locals.store!.id, which, viewer, new Date());
	if (outcome === 'not-found') error(404);
	return { cancel: { number, outcome } };
}

/** Null: the account has no such order, or nobody is signed in. */
export async function again(event: RequestEvent, form: FormData) {
	const { locals, cookies, url, getClientAddress } = event;
	const { order, products } = againForm.parse(Object.fromEntries(form));
	const result = await orderAgain(
		{
			storeId: locals.store!.id,
			ip: getClientAddress(),
			now: new Date(),
			accountId: locals.account?.id ?? null,
			token: cartToken(cookies)
		},
		order,
		productIds(products)
	);
	if (result?.forgetToken) clearCartCookie(cookies, url);
	return result;
}
