// The cart as the components see it, shared through context and never as a module-level value, so
// it is never shared between requests on the server.
import { getContext, setContext, untrack } from 'svelte';
import { resolve } from '$app/paths';
import { createCartSync } from './cart-sync.ts';
import type { CartAnswer, CartChange, CartView } from './templates/types.ts';

const key = Symbol('cart');

export class CartState {
	#view: CartView = $state.raw()!;
	/** The drawer. */
	open = $state(false);
	#sync;

	constructor(initial: CartView) {
		this.#view = initial;
		this.#sync = createCartSync(initial, (next) => (this.#view = next));
	}

	get view() {
		return this.#view;
	}

	/** A cart that a page was loaded with. */
	adopt(view: CartView) {
		untrack(() => this.#sync.adopt(view));
	}

	quantity(productId: string) {
		return this.view.lines.find((line) => line.productId === productId)?.quantity ?? 0;
	}

	/** Null: the change may not have been made. */
	change(change: CartChange, productId = '', code = '') {
		const body = new FormData();
		body.set('change', change);
		body.set('product', productId);
		body.set('code', code);
		return this.#sync.ask(() => this.#fetch({ method: 'POST', body }));
	}

	/** "Order again". Null: the items may not have been added. */
	again(order: string, products?: string[]) {
		const body = new FormData();
		body.set('change', 'again');
		body.set('order', order);
		body.set('products', products?.join(',') ?? '');
		return this.#sync.ask(() => this.#fetch({ method: 'POST', body }));
	}

	/** Reads the cart again: what is shown may be old. */
	refresh() {
		void this.#sync.ask(() => this.#fetch());
	}

	openDrawer() {
		this.open = true;
		// Prices and availability may have changed since the page was loaded.
		this.refresh();
	}

	async #fetch(init: RequestInit = {}): Promise<CartAnswer> {
		const reply = await fetch(resolve('/(shop)/cart/data'), {
			...init,
			headers: { accept: 'application/json' }
		});
		if (!reply.ok) throw new Error(`The cart answered ${reply.status}`);
		return (await reply.json()) as CartAnswer;
	}
}

export const setCart = (initial: CartView) => setContext(key, new CartState(initial));
export const getCart = () => getContext<CartState>(key);
