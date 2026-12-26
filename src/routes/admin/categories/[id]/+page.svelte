<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import CategoryForm from '#lib/ui/admin/CategoryForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{data.category.name} | {m.admin()}</title></svelte:head>

<!-- A saved one gives a new form, with what is now stored. -->
{#key `${data.category.id} ${data.category.version}`}
	<CategoryForm
		values={data.category.values}
		key={data.key}
		category={data.category}
		failed={form}
		saved={data.saved}
	/>
{/key}
