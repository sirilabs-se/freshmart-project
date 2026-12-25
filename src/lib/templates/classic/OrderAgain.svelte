<!-- "Order again": one press adds once, as the button waits for the answer. Without JavaScript the
form goes to the cart, which says the same. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import type { Again } from '../types.ts';
	import { againAdded } from './again-text.ts';
	import AgainNotice from './AgainNotice.svelte';

	type Props = {
		number: string;
		/** Only these products of the order. */
		products?: string[];
		label: string;
		name?: string;
		variant?: 'primary' | 'secondary';
	};

	let { number, products, label, name, variant = 'primary' }: Props = $props();

	const cart = getCart();
	const toasts = getToasts();
	let sending = $state(false);
	let result = $state<Again | null>(null);
	let problem = $state<'gone' | 'no-answer' | null>(null);

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (sending) return;
		sending = true;
		result = problem = null;
		const answer = await cart.again(number, products);
		sending = false;
		if (answer?.again) {
			result = answer.again;
			toasts.show(againAdded(result));
		} else problem = answer ? 'gone' : 'no-answer';
	}
</script>

<form method="POST" action="{resolve('/(shop)/cart')}?/again" onsubmit={send}>
	<input type="hidden" name="order" value={number} />
	{#if products}<input type="hidden" name="products" value={products.join(',')} />{/if}
	<Button type="submit" {variant} aria-label={name} aria-disabled={sending}>{label}</Button>
</form>
<div role="status" class="w-full empty:hidden">
	{#if result}<AgainNotice {result} />{/if}
</div>
{#if problem}
	<p role="alert" class="w-full font-medium text-danger">
		{problem === 'gone' ? m.again_gone() : m.again_no_answer()}
	</p>
{/if}
