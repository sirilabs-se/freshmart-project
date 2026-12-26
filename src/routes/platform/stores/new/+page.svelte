<script lang="ts">
	import NewStoreForm from '#lib/ui/platform/NewStoreForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<NewStoreForm id={data.id} domain={data.domain} {form} />
