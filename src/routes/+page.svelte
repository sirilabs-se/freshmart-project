<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<h1 class="p-8 text-3xl font-bold">{data.storeName}</h1>
