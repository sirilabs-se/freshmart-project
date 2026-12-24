<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<link rel="canonical" href={data.canonical} />
</svelte:head>

<data.template.ContentPage
	shop={data.shop}
	slug={data.slug}
	html={data.html}
	textLocale={data.textLocale}
/>
