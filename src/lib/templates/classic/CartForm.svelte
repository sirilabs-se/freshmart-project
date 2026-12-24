<!-- One change of the cart. Without JavaScript the form is sent and the page comes back. -->
<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import type { CartChange } from '../types.ts';
	import { cartMade, cartText } from './cart-text.ts';

	type Props = {
		change: CartChange;
		productId?: string;
		/** Reads out a change that was made, instead of a toast. */
		say?: (text: string) => void;
		/** Called when the button that had the focus is gone. */
		lost?: () => void;
		done?: () => void;
		children: Snippet;
	};

	let { change, productId = '', say, lost, done, children }: Props = $props();

	const cart = getCart();
	const toasts = getToasts();

	async function send(event: SubmitEvent) {
		event.preventDefault();
		// The form may be gone when the answer comes.
		const box = (event.currentTarget as HTMLElement).closest('[data-cart-control]');
		const hadFocus = !!box?.contains(document.activeElement);
		const after = { say, lost, done };

		const answer = await cart.change(change, productId);
		const outcome = answer?.outcome;
		if (!outcome) toasts.show(m.cart_failed(), 'problem');
		else {
			const text = cartText(outcome, answer.name, answer.quantity);
			if (!cartMade(outcome)) toasts.show(text, 'problem');
			else if (after.say) after.say(text);
			else toasts.show(text);
		}
		after.done?.();
		await tick();
		if (hadFocus && (document.activeElement ?? document.body) === document.body) after.lost?.();
	}
</script>

<form method="POST" action={resolve('/(shop)/cart/data')} class="contents" onsubmit={send}>
	<input type="hidden" name="change" value={change} />
	<input type="hidden" name="product" value={productId} />
	<!-- Where a form sent without JavaScript comes back to. -->
	<input type="hidden" name="back" value={page.url.pathname + page.url.search} />
	{@render children()}
</form>
