<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import EmptyState from '#lib/ui/EmptyState.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { Shop } from '../types.ts';

	let { shop }: { shop: Shop } = $props();

	const start = $derived(
		shop.categories[0]
			? resolve('/(shop)/c/[category]', { category: shop.categories[0].slug })
			: resolve('/(shop)')
	);
</script>

<EmptyState title={m.cart_empty()} text={m.cart_empty_text()} href={start} action={m.cart_start()}>
	{#snippet picture()}<Icon name="cart" class="size-16 text-brand-800" />{/snippet}
</EmptyState>
