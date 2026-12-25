<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title
		>{data.placed ? m.order_placed_title() : m.order_title({ number: data.order.number })} |
		{data.shop.name}</title
	>
	<meta name="robots" content="noindex" />
	<!-- The address holds the order's token. -->
	<meta name="referrer" content="strict-origin" />
</svelte:head>

<data.template.Order
	shop={data.shop}
	order={data.order}
	placed={data.placed}
	asked={data.asked}
	cancelled={form?.cancel ?? null}
/>
