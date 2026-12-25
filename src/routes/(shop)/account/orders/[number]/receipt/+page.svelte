<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Receipt from '#lib/ui/Receipt.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.receipt_title()} {data.receipt.number} | {data.shop.name}</title>
</svelte:head>

<Receipt
	receipt={data.receipt}
	back={resolve('/(shop)/account/orders/[number]', { number: data.receipt.number })}
/>
