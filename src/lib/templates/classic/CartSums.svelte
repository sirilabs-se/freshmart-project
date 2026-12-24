<script lang="ts">
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	const cart = getCart();
	const amount = (ore: number) => formatAmount(ore, getLocale());
</script>

<dl class="grid grid-cols-2 gap-y-1.5 tabular-nums [&_dd]:text-right">
	<dt class="text-muted">{m.cart_subtotal()}</dt>
	<dd>{amount(cart.view.subtotalOre)}</dd>
	{#if cart.view.discountOre}
		<dt class="text-muted">{m.cart_discount()}</dt>
		<dd class="font-semibold text-offer-800">−{amount(cart.view.discountOre)}</dd>
	{/if}
	<dt class="text-muted">{m.cart_delivery()}</dt>
	<dd>{cart.view.deliveryOre ? amount(cart.view.deliveryOre) : m.cart_free()}</dd>
	<dt class="pt-1 text-lg font-bold">{m.cart_total()}</dt>
	<dd class="pt-1 text-lg font-bold">{amount(cart.view.totalOre)}</dd>
</dl>
{#if cart.view.blocked}
	<p class="mt-3 text-sm font-semibold text-danger">{m.cart_blocked()}</p>
{/if}
