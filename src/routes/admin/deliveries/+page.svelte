<script lang="ts">
	import DeliveryList from '#lib/ui/admin/DeliveryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<DeliveryList orders={data.orders} />
