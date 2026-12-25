<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import OrderView from '#lib/ui/admin/OrderView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.order_title({ number: data.order.number })} | {m.admin()}</title>
</svelte:head>

<!-- Ticks and messages belong to one order. -->
{#key data.order.number}
	<OrderView
		order={data.order}
		now={data.now}
		owner={data.owner}
		asked={data.asked}
		correcting={data.correcting}
		{form}
	/>
{/key}
