<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import CategoryForm from '#lib/ui/admin/CategoryForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_category_new()} | {m.admin()}</title></svelte:head>

<CategoryForm values={data.values} key={data.key} failed={form} />
