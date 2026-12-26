<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import {
		maxPageLength,
		pageLength,
		type ContentLocale,
		type ContentSlug
	} from '#lib/domain/content-pages.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import EditorForm from './EditorForm.svelte';
	import { languageName, pageName } from './page-names.ts';

	type Props = {
		slug: ContentSlug;
		locale: ContentLocale;
		defaultLocale: ContentLocale;
		body: string;
		hash: string;
		state: 'written' | 'fallback' | 'missing';
		html: string;
		failed: {
			body: string;
			hash: string;
			problem: 'done' | 'changed' | 'empty' | 'too-long' | null;
			html: string;
		} | null;
		saved: boolean;
		removed: boolean;
		/** The shop's page, drawn with this HTML. */
		preview: Snippet<[html: string]>;
	};

	let {
		slug,
		locale,
		defaultLocale,
		body: stored,
		hash,
		state: pageState,
		html: storedHtml,
		failed,
		saved,
		removed,
		preview
	}: Props = $props();

	let body = $state(untrack(() => failed?.body ?? stored));
	const dirty = $derived(body !== stored);
	const length = $derived(pageLength(body));

	// The preview follows the typing after a pause.
	let typed = $state<string | null>(null);
	let interactive = $state(false);
	onMount(() => {
		interactive = true;
	});
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asked = 0;
	async function refresh() {
		const data = new FormData();
		data.set('body', body);
		const turn = ++asked;
		try {
			const reply = await fetch(resolve('/admin/settings/pages/preview'), {
				method: 'POST',
				body: data
			});
			if (reply.ok && turn === asked) typed = ((await reply.json()) as { html: string }).html;
		} catch {
			// The preview stays as it was; saving says when there is no connection.
		}
	}
	function followTyping() {
		clearTimeout(timer);
		timer = setTimeout(() => void refresh(), 500);
	}
	const shown = $derived(typed ?? failed?.html ?? storedHtml);

	const language = $derived(languageName[locale]());
	/** What readers of this language see when the text is gone. */
	const afterRemoval = $derived(
		[
			locale !== defaultLocale
				? m.admin_page_remove_else({ language: languageName[defaultLocale]() })
				: m.admin_page_remove_none(),
			slug === 'terms' || slug === 'privacy' ? m.admin_page_remove_checkout() : '',
			slug === 'contact' ? m.admin_page_remove_contact() : ''
		]
			.filter(Boolean)
			.join(' ')
	);
</script>

<a href={resolve('/admin/settings/pages')} class="link inline-flex min-h-11 items-center">
	{m.admin_settings_pages()}
</a>
<h1 class="text-2xl font-bold tracking-tight wrap-anywhere">{pageName[slug]()}: {language}</h1>

<p role="status" class="mt-2 font-semibold text-brand-800">
	{#if saved && !failed}{m.admin_product_saved()}{:else if removed && !failed}
		{m.admin_page_removed()}
	{/if}
</p>

{#if failed?.problem === 'changed'}
	<div role="alert" class="card mt-2 grid max-w-3xl justify-items-start gap-2 p-4">
		<p>{m.admin_changed()}</p>
		<a
			href={resolve('/admin/settings/pages/[slug]/[locale]', { slug, locale })}
			class="link"
			target="_blank"
		>
			{m.admin_page_see_newest()}
		</a>
	</div>
{/if}

{#if pageState !== 'missing'}
	<a
		href={resolve('/(shop)/[page=contentPage]', { page: slug })}
		class="link inline-flex min-h-11 items-center"
		target="_blank"
	>
		{m.admin_page_see()}
	</a>
{/if}

<EditorForm {dirty} multipart>
	{#snippet children(busy)}
		<input type="hidden" name="hash" value={failed?.hash ?? hash} />
		<div class="card grid gap-3 p-4">
			<div>
				<label for="body" class="label">{m.admin_page_text()}</label>
				<textarea
					id="body"
					name="body"
					rows="16"
					class="field py-2"
					lang={locale}
					aria-invalid={failed?.problem === 'empty' || length > maxPageLength ? 'true' : undefined}
					aria-describedby="body-help{failed?.problem === 'empty' ? ' body-error' : ''}"
					oninput={followTyping}
					bind:value={body}></textarea>
				<p id="body-help" class="mt-1.5 text-sm wrap-anywhere text-muted">
					{m.admin_page_help()}
				</p>
				{#if failed?.problem === 'empty'}
					<p id="body-error" class="error">{m.admin_page_empty()}</p>
				{/if}
				{#if length > maxPageLength - 5000}
					<p role="status" class={length > maxPageLength ? 'error' : 'text-sm'}>
						{m.admin_page_count({ count: length, max: maxPageLength })}
					</p>
				{/if}
			</div>
			<div class="flex flex-wrap gap-2">
				<Button type="submit" disabled={busy || (interactive && length > maxPageLength)}>
					{m.admin_product_save()}
				</Button>
				<noscript>
					<button type="submit" class="btn btn-secondary" formaction="?/preview">
						{m.admin_settings_preview_run()}
					</button>
				</noscript>
			</div>
		</div>
	{/snippet}
</EditorForm>

{@render preview(shown)}

{#if pageState === 'written'}
	<details class="mt-6 max-w-3xl">
		<summary class="link flex min-h-11 cursor-pointer items-center">
			{m.admin_page_remove()}
		</summary>
		<form
			method="POST"
			action="?/remove"
			enctype="multipart/form-data"
			class="card grid justify-items-start gap-3 p-4"
			{@attach enhance()}
		>
			<input type="hidden" name="hash" value={hash} />
			<p>{afterRemoval}</p>
			<Button type="submit">{m.admin_page_remove_yes()}</Button>
		</form>
	</details>
{/if}
