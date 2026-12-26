<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import ContentPreview from '#lib/templates/classic/ContentPreview.svelte';
	import PageEditor from '#lib/ui/admin/PageEditor.svelte';
	import { languageName, pageName } from '#lib/ui/admin/page-names.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{pageName[data.slug]()}: {languageName[data.locale]()} | {m.admin()}</title>
</svelte:head>

<!-- Another page, or a saved text, gives a new form. -->
{#key `${data.slug} ${data.locale} ${data.hash}`}
	<PageEditor
		slug={data.slug}
		locale={data.locale}
		defaultLocale={data.defaultLocale}
		body={data.body}
		draft={data.draft}
		hash={data.hash}
		state={data.state}
		contactDetails={!!(
			data.look.contactEmail ||
			data.look.contactPhone ||
			data.look.contactAddress
		)}
		html={data.html}
		failed={form}
		saved={data.saved}
		removed={data.removed}
	>
		{#snippet preview(html)}
			<ContentPreview look={data.look} slug={data.slug} {html} textLocale={data.locale} />
		{/snippet}
	</PageEditor>
{/key}
