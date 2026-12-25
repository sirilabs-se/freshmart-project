<script lang="ts">
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const cart = getCart();
	$effect.pre(() => cart.adopt(form?.cart ?? data.current));
</script>

<svelte:head><title>{m.checkout_title()} | {data.shop.name}</title></svelte:head>

<data.template.Checkout shop={data.shop} page={data} form={form ?? null} />
