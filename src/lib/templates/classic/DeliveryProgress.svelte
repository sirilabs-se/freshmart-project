<!-- How much is left to free delivery. Nothing for a store where delivery is never free. -->
<script lang="ts">
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	const cart = getCart();
	const from = $derived(cart.view.freeDeliveryFromOre);
	const left = $derived(cart.view.untilFreeDeliveryOre);
</script>

{#if from !== null && left !== null}
	<p class="text-sm tabular-nums">
		{left ? m.cart_until_free({ amount: formatAmount(left, getLocale()) }) : m.cart_has_free()}
	</p>
	<progress
		class="mt-2 block h-2 w-full appearance-none overflow-hidden rounded-full bg-brand-200 [&::-moz-progress-bar]:bg-brand-800 [&::-webkit-progress-bar]:bg-brand-200 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand-800"
		max={from || 1}
		value={from ? Math.min(cart.view.subtotalOre, from) : 1}
		aria-label={m.cart_progress()}
	></progress>
{/if}
