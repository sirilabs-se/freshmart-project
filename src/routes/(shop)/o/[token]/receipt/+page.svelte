<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import Receipt from '#lib/ui/Receipt.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.receipt_title()} {data.receipt.number} | {data.shop.name}</title>
	<meta name="robots" content="noindex" />
	<!-- The address holds the order's token. -->
	<meta name="referrer" content="strict-origin" />
</svelte:head>

<Receipt
	receipt={data.receipt}
	back={resolve('/(shop)/o/[token]', { token: page.params.token! })}
/>
