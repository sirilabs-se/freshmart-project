<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import ProductImport from '#lib/ui/admin/ProductImport.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_import()} | {m.admin()}</title></svelte:head>

<ProductImport kept={data.kept} gone={data.gone} refused={form?.refused ?? null} />
