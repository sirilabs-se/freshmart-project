<script lang="ts">
	// "Save 20%" for an offer, otherwise "Organic".
	import { m } from '#lib/paraglide/messages.js';
	import type { ProductSummary } from '../types.ts';

	let { product }: { product: ProductSummary } = $props();
	const saving = $derived(product.offer?.savingPercent ?? null);
</script>

{#if saving !== null}
	<span class="rounded-full bg-offer-400 px-2.5 py-1 text-xs font-bold text-ink">
		{m.save_percent({ percent: String(saving) })}
	</span>
{:else if product.isOrganic}
	<span class="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">
		{m.organic()}
	</span>
{/if}
