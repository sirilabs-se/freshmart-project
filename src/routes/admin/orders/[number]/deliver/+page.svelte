<script lang="ts">
	import DeliverOrder from '#lib/ui/admin/DeliverOrder.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<DeliverOrder order={data.order} {form} />
