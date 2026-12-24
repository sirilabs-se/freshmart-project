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
		'too-many': () => m.cart_too_many()
	};
	return texts[outcome]();
}

export const cartMade = (outcome: CartOutcome) =>
	['added', 'changed', 'removed', 'cleared'].includes(outcome);
