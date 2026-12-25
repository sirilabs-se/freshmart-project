<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import PackingSlip from '#lib/ui/admin/PackingSlip.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.admin_packing_slip()} {data.order.number} | {data.storeName}</title>
</svelte:head>

<PackingSlip order={data.order} storeName={data.storeName} now={data.now} />
