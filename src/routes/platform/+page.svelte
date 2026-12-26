<script lang="ts">
	import StoreList from '#lib/ui/platform/StoreList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<StoreList stores={data.stores} search={data.search} />
