<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const title = $derived(`${data.product.name} | ${data.shop.name}`);
	// The text is made on the server, with no `<` in it.
	const jsonLd = $derived(`<script type="application/ld+json">${data.jsonLd}</${'script'}>`);
</script>

<svelte:head>
	<title>{title}</title>
	<link rel="canonical" href={data.canonical} />
	<meta property="og:title" content={title} />
	{#if data.description}
		<meta property="og:description" content={data.description} />
	{/if}
	<meta property="og:url" content={data.canonical} />
	<meta property="og:type" content="product" />
	<meta property="og:site_name" content={data.shop.name} />
	{#if data.picture}
		<meta property="og:image" content={data.picture} />
	{/if}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- escaped on the server -->
	{@html jsonLd}
</svelte:head>

<data.template.Product shop={data.shop} product={data.product} related={data.related} />
