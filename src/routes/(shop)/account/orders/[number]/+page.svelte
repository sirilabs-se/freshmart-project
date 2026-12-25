<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.order_title({ number: data.order.number })} | {data.shop.name}</title>
</svelte:head>

<!-- Another order starts afresh, without the last one's messages. -->
{#key data.order.number}
	<data.template.Order
		shop={data.shop}
		order={data.order}
		placed={false}
		account
		asked={data.asked}
		cancelled={form?.cancel ?? null}
		receiptHref={resolve('/(shop)/account/orders/[number]/receipt', {
			number: data.order.number
		})}
	/>
{/key}
