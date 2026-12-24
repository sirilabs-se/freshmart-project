import { m } from '#lib/paraglide/messages.js';
import type { CartOutcome } from '../types.ts';

/** What to say about a change of the cart. */
export function cartText(outcome: CartOutcome, name: string | null = null, quantity = 0) {
	const product = name ?? '';
	const texts: Record<CartOutcome, () => string> = {
		added: () => m.cart_added({ name: product }),
		changed: () => m.cart_changed({ name: product, quantity }),
		removed: () => m.cart_removed({ name: product }),
		cleared: () => m.cart_cleared(),
		'at-max': () => m.cart_at_max(),
		full: () => m.cart_full(),
		unavailable: () => m.cart_unavailable(),
		gone: () => m.cart_gone(),
		'too-many': () => m.cart_too_many(),
		'code-added': () => m.code_added(),
		'code-removed': () => m.code_removed(),
		'code-empty': () => m.code_empty(),
		'code-unknown': () => m.code_unknown(),
		'code-expired': () => m.code_expired(),
		'code-sign-in': () => m.code_sign_in(),
		'code-not-first': () => m.code_not_first(),
		'code-too-many': () => m.code_too_many(),
		'no-cart': () => m.code_no_cart()
	};
	return texts[outcome]();
}

export const cartMade = (outcome: CartOutcome) =>
	['added', 'changed', 'removed', 'cleared', 'code-added', 'code-removed'].includes(outcome);
