<script lang="ts">
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const cart = getCart();
	$effect.pre(() => cart.adopt(data.current));
</script>

<svelte:head><title>{m.cart_title()} | {data.shop.name}</title></svelte:head>

<data.template.Cart
	shop={data.shop}
	confirmClear={data.confirmClear}
	codeNote={data.codeNote}
	again={form?.again ?? null}
/>
