<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import ProductList from '#lib/ui/admin/ProductList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_nav_products()} | {m.admin()}</title></svelte:head>

<ProductList {...data} />
