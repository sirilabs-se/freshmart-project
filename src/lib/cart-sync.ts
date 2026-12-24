// Keeps what the browser shows of the cart. Requests are sent one at a time, so that each change
// is counted and the first one has set the cookie before the next is sent. An answer that was
// read before what is shown never replaces it.
export function createCartSync<Cart extends { readAt: number }>(
	initial: Cart,
	show: (cart: Cart) => void
) {
	let shown = initial;
	let queue: Promise<unknown> = Promise.resolve();
	let waiting = 0;

	/** `readAt` 0: there was no cart to read. */
	function put(cart: Cart) {
		if (cart.readAt && cart.readAt < shown.readAt) return;
		shown = cart;
		show(cart);
	}

	/** A cart that came with a page, not as an answer to a question here. */
	function adopt(cart: Cart) {
		// While a question is out, "no cart" may be from before it.
		if (!cart.readAt && waiting) return;
		put(cart);
	}

	/** Asks after the questions before. Null: there was no answer. */
	function ask<Answer extends { cart: Cart }>(question: () => Promise<Answer>) {
		waiting++;
		const answer = queue.then(async () => {
			const found = await question().catch(() => null);
			waiting--;
			if (found) put(found.cart);
			return found;
		});
		queue = answer;
		return answer;
	}

	return { adopt, ask };
}
