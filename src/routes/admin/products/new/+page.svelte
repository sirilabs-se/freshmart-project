<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import ProductForm from '#lib/ui/admin/ProductForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_product_new()} | {m.admin()}</title></svelte:head>

<ProductForm {...data} failed={form} />
