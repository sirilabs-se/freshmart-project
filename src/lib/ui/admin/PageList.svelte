<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ContentLocale, ContentSlug } from '#lib/domain/content-pages.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { languageName, pageName } from './page-names.ts';

	type Props = {
		pages: {
			slug: ContentSlug;
			locales: { locale: ContentLocale; state: 'written' | 'fallback' | 'details' | 'missing' }[];
		}[];
		defaultLocale: ContentLocale;
	};

	let { pages, defaultLocale }: Props = $props();

	const stateText = (state: 'written' | 'fallback' | 'details' | 'missing') =>
		state === 'written'
			? m.admin_page_written()
			: state === 'details'
				? m.admin_page_details()
				: state === 'missing'
					? m.admin_page_missing()
					: m.admin_page_fallback({ language: languageName[defaultLocale]() });
</script>

<a href={resolve('/admin/settings')} class="link inline-flex min-h-11 items-center">
	{m.admin_nav_settings()}
</a>
<h1 class="text-2xl font-bold tracking-tight">{m.admin_settings_pages()}</h1>

<ul class="card mt-4 max-w-3xl divide-y divide-line">
	{#each pages as page (page.slug)}
		<li class="p-4">
			<h2 class="font-bold">{pageName[page.slug]()}</h2>
			<ul>
				{#each page.locales as { locale, state } (locale)}
					<li class="flex flex-wrap items-center gap-x-3">
						<a
							href={resolve('/admin/settings/pages/[slug]/[locale]', { slug: page.slug, locale })}
							class="link flex min-h-11 items-center"
							aria-label="{pageName[page.slug]()}: {languageName[locale]()}"
						>
							{languageName[locale]()}
						</a>
						<span class="text-sm text-muted">{stateText(state)}</span>
					</li>
				{/each}
			</ul>
		</li>
	{/each}
</ul>
