<script lang="ts">
	// The shop's page as it will look, in the store's colours.
	import { storeShades, templateShades } from '#lib/domain/brand-colours.ts';
	import type { ContentSlug } from '#lib/domain/content-pages.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { Shop } from '../types.ts';
	import ContentBody from './ContentBody.svelte';

	type Props = {
		look: Pick<
			Shop,
			'brandColor' | 'accentColor' | 'contactEmail' | 'contactPhone' | 'contactAddress'
		>;
		slug: ContentSlug;
		html: string;
		textLocale: 'sv' | 'en';
	};

	let { look, slug, html, textLocale }: Props = $props();

	// Only the `#rrggbb` values that storeShades() made reach the style.
	const style = $derived(
		Object.entries({
			...templateShades,
			...storeShades(look.brandColor, look.accentColor).shades
		})
			.map(([name, value]) => `--color-${name}:${value};`)
			.join('')
	);
</script>

<section aria-label={m.admin_settings_preview()} class="mt-6 max-w-3xl">
	<h2 class="text-lg font-bold">{m.admin_settings_preview()}</h2>
	<article {style} class="mt-2 min-w-0 rounded-control border border-line bg-page px-4 py-8">
		<ContentBody contact={look} {slug} {html} {textLocale} titleTag="h2" />
	</article>
</section>
