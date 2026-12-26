<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import CategoryList from '#lib/ui/admin/CategoryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_nav_categories()} | {m.admin()}</title></svelte:head>

<CategoryList categories={data.categories} />
