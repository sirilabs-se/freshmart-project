<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.home_title()} | {data.shop.name}</title>
</svelte:head>

<h1 class="shell py-10 text-3xl font-bold wrap-anywhere">{data.shop.name}</h1>
