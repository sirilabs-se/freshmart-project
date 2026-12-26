<script lang="ts">
	import type { ContentSlug } from '#lib/domain/content-pages.ts';
	import type { Shop } from '../types.ts';
	import ContentBody from './ContentBody.svelte';
	import { pageTitle } from './page-titles.ts';

	type Props = { shop: Shop; slug: ContentSlug; html: string | null; textLocale: 'sv' | 'en' };

	let { shop, slug, html, textLocale }: Props = $props();
</script>

<svelte:head>
	<title>{pageTitle(slug)} | {shop.name}</title>
</svelte:head>

<article class="shell max-w-3xl! py-10">
	<ContentBody contact={shop} {slug} {html} {textLocale} />
</article>
