<script lang="ts">
	import { storeShades, templateShades } from '#lib/domain/brand-colours.ts';
	import { seedlingFavicon } from '#lib/ui/seedling.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const Layout = $derived(data.template.Layout);
	const shades = $derived(storeShades(data.shop.brandColor, data.shop.accentColor).shades);
	// Only the `#rrggbb` values that storeShades() made reach this text.
	const style = $derived(
		Object.entries(shades)
			.map(([name, value]) => `--color-${name}:${value};`)
			.join('')
	);
	const favicon = $derived(seedlingFavicon(shades['brand-800'] ?? templateShades['brand-800']));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	{#if data.shop.tagline}
		<meta name="description" content={data.shop.tagline} />
	{/if}
	{#if style}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- checked colours only -->
		{@html `<style>:root{${style}}</style>`}
	{/if}
</svelte:head>

<Layout shop={data.shop}>
	{@render children()}
</Layout>
