<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import ProductForm from '#lib/ui/admin/ProductForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{data.product.name} | {m.admin()}</title></svelte:head>

<!-- A saved product gives a new form, with what is now stored. -->
{#key `${data.product.id} ${data.product.version}`}
	<ProductForm {...data} values={data.product.values} failed={form} />
{/key}
