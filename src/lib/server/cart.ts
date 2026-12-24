// What the routes of the shop do with carts.
import type { RequestEvent } from '@sveltejs/kit';
import { cartToken, clearCartCookie } from './cart-cookie.ts';
import { describeError } from './error-log.ts';
import { mergeCart, viewCart, type Cart } from './modules/ordering/index.ts';
import { imageUrl } from './storage/image-url.ts';

/**
 * The cart as pages get it. `readAt` orders the answers, so that the browser never puts an older
 * one over a newer one: it is taken before a cart is read, and after a change has been made. It is 0 when there was nothing to read, so that the
 * pages of such visitors are all alike.
 */
export function cartView({ lines, ...cart }: Cart, readAt: number) {
	return {
		readAt,
		...cart,
		lines: lines.map(({ imageKey, ...line }) => ({ ...line, image: imageUrl(imageKey) }))
	};
}

export async function currentCart({ locals, cookies }: RequestEvent) {
	const now = Date.now();
	const who = { accountId: locals.account?.id ?? null, token: cartToken(cookies) };
	const cart = await viewCart(locals.store!.id, who, new Date(now));
	return cartView(cart, who.accountId || who.token ? now : 0);
}

const codeOutcomes = [
	'code-added',
	'code-removed',
	'code-empty',
	'code-unknown',
	'code-expired',
	'code-sign-in',
	'code-not-first',
	'code-too-many',
	'no-cart'
] as const;

/** A note about a code, if it is one that this app writes. */
export function codeNoteOf(note: unknown) {
	if (!Array.isArray(note)) return null;
	const outcome = codeOutcomes.find((known) => known === note[0]);
	const typed: unknown = note[1];
	return outcome && typeof typed === 'string' ? { outcome, typed } : null;
}

/**
 * Adds the guest cart to the account's after signing in. A failure does not stop the sign-in: the
 * cookie stays, and the cart is added at the next change.
 */
export async function mergeAfterSignIn({ locals, cookies, url }: RequestEvent, accountId: string) {
	const token = cartToken(cookies);
	if (!locals.store || !token) return;
	try {
		await mergeCart(locals.store.id, accountId, token, new Date());
		clearCartCookie(cookies, url);
	} catch (error) {
		console.error(`Merging a cart: ${describeError(error)}`);
	}
}
