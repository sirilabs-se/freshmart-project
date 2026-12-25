<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const Orders = $derived(data.template.Orders);
</script>

<svelte:head>
	<title>{m.orders()} | {data.shop.name}</title>
</svelte:head>

<Orders shop={data.shop} view={data.view} cancelled={form?.cancel ?? null} />
