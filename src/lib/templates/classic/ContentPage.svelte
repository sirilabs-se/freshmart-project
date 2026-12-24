<script lang="ts">
	import type { ContentSlug } from '#lib/domain/content-pages.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { Shop } from '../types.ts';
	import { pageTitle } from './page-titles.ts';

	type Props = { shop: Shop; slug: ContentSlug; html: string | null; textLocale: 'sv' | 'en' };

	let { shop, slug, html, textLocale }: Props = $props();

	const title = $derived(pageTitle(slug));

	// The store's text is plain HTML without classes, so it is styled from here.
	const prose = [
		'space-y-4 wrap-anywhere',
		'[&_h2]:pt-4 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:pt-2 [&_h3]:text-xl [&_h3]:font-bold',
		'[&_:is(h4,h5,h6)]:font-bold',
		'[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mt-1',
		'[&_a]:font-semibold [&_a]:text-brand-800 [&_a]:underline [&_a]:underline-offset-4',
		'[&_blockquote]:border-l-4 [&_blockquote]:border-line [&_blockquote]:pl-4',
		'[&_pre]:overflow-x-auto [&_pre]:rounded-control [&_pre]:bg-tile [&_pre]:p-4',
		'[&_hr]:border-line',
		// A wide table scrolls inside its box; its words are not broken apart.
		'[&_div:has(>table)]:overflow-x-auto [&_table]:w-full [&_table]:border-collapse',
		'[&_:is(th,td)]:border [&_:is(th,td)]:border-line [&_:is(th,td)]:px-3 [&_:is(th,td)]:py-2',
		'[&_:is(th,td)]:text-left [&_:is(th,td)]:wrap-normal [&_th]:bg-tile'
	].join(' ');
</script>

<svelte:head>
	<title>{title} | {shop.name}</title>
</svelte:head>

<article class="shell max-w-3xl! py-10">
	<h1 class="text-3xl font-bold tracking-tight wrap-anywhere">{title}</h1>

	{#if slug === 'contact' && (shop.contactEmail || shop.contactPhone || shop.contactAddress)}
		<address class="mt-6 space-y-2 wrap-anywhere not-italic">
			{#if shop.contactEmail}
				<p><a class="link" href="mailto:{shop.contactEmail}">{shop.contactEmail}</a></p>
			{/if}
			{#if shop.contactPhone}
				<p><a class="link" href="tel:{shop.contactPhone}">{shop.contactPhone}</a></p>
			{/if}
			{#if shop.contactAddress}<p>{shop.contactAddress}</p>{/if}
		</address>
	{/if}

	{#if html}
		<div class="mt-6 {prose}" lang={textLocale === getLocale() ? undefined : textLocale}>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- made safe on the server (markdown.ts) -->
			{@html html}
		</div>
	{/if}
</article>
