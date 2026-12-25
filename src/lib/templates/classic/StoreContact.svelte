<!-- How to reach the store about an order. -->
<script lang="ts">
	import type { Shop } from '../types.ts';

	let { shop }: { shop: Shop } = $props();
</script>

<p class="flex flex-wrap gap-x-4 wrap-anywhere text-ink">
	{#if shop.contactPhone}
		<a
			href="tel:{shop.contactPhone.replace(/[^+\d]/g, '')}"
			class="link inline-flex min-h-11 items-center"
		>
			{shop.contactPhone}
		</a>
	{/if}
	{#if shop.contactEmail}
		<a href="mailto:{shop.contactEmail}" class="link inline-flex min-h-11 items-center">
			{shop.contactEmail}
		</a>
	{/if}
</p>
