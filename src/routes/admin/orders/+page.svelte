<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import OrderList from '#lib/ui/admin/OrderList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.admin_nav_orders().replaceAll('\u00ad', '')} | {m.admin()}</title>
</svelte:head>

<OrderList {...data} />
