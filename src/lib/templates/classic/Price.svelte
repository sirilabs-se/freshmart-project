<script lang="ts">
	// The price, the comparison price and, for an offer, the price before it.
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { formatComparison } from '#lib/domain/format-product.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { ProductSummary } from '../types.ts';

	let { product }: { product: ProductSummary } = $props();
</script>

<p class="pt-2 text-lg font-bold tabular-nums">
	<span class={product.offer ? 'text-offer-800' : ''}>
		{#if product.offer}<span class="sr-only">{m.price_now()} </span>{/if}
		{formatAmount(product.priceOre, getLocale())}
	</span>
	{#if product.offer}
		<span class="block text-sm font-normal text-muted sm:inline">
			<span class="sr-only">{m.price_before()} </span>
			<s>{formatAmount(product.offer.beforeOre, getLocale())}</s>
		</span>
	{/if}
</p>
<p class="text-sm text-muted tabular-nums">
	{formatComparison(product.comparisonPrice, getLocale())}
</p>
{#if product.offer}
	<p class="mt-0.5 text-xs text-muted">{m.lowest_price_note()}</p>
{/if}
