<script lang="ts">
	import StorePage from '#lib/ui/platform/StorePage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<!-- Another store gives a new form. -->
{#key data.store.id}
	<StorePage store={data.store} owner={data.owner} sent={data.sent} {form} />
{/key}
