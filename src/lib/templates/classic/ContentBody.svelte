<script lang="ts">
	// A store's page: its title, the contact details on the contact page and the store's text.
	import type { ContentSlug } from '#lib/domain/content-pages.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { Shop } from '../types.ts';
	import { pageTitle } from './page-titles.ts';

	type Props = {
		contact: Pick<Shop, 'contactEmail' | 'contactPhone' | 'contactAddress'>;
		slug: ContentSlug;
		html: string | null;
		textLocale: 'sv' | 'en';
		/** A lower level where the page has a title already, as in the admin's preview. */
		titleTag?: 'h1' | 'h2';
	};

	let { contact, slug, html, textLocale, titleTag = 'h1' }: Props = $props();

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

<svelte:element this={titleTag} class="text-3xl font-bold tracking-tight wrap-anywhere">
	{pageTitle(slug)}
</svelte:element>

{#if slug === 'contact' && (contact.contactEmail || contact.contactPhone || contact.contactAddress)}
	<address class="mt-6 space-y-2 wrap-anywhere not-italic">
		{#if contact.contactEmail}
			<p><a class="link" href="mailto:{contact.contactEmail}">{contact.contactEmail}</a></p>
		{/if}
		{#if contact.contactPhone}
			<p><a class="link" href="tel:{contact.contactPhone}">{contact.contactPhone}</a></p>
		{/if}
		{#if contact.contactAddress}<p>{contact.contactAddress}</p>{/if}
	</address>
{/if}

{#if html}
	<div class="mt-6 {prose}" lang={textLocale === getLocale() ? undefined : textLocale}>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- made safe on the server (markdown.ts) -->
		{@html html}
	</div>
{/if}
