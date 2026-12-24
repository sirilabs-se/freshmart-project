<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.home_title()} | {data.shop.name}</title>
</svelte:head>

<data.template.Home shop={data.shop} content={data.content} accountDeleted={data.accountDeleted} />
