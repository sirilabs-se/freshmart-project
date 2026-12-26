<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { isBlank } from '#lib/domain/account.ts';
	import {
		marksIn,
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
		/** What the field starts with when there is no text. */
		draft: string | null;
		hash: string;
		state: 'written' | 'fallback' | 'details' | 'missing';
		/** The store has contact details, which the contact page shows also without a text. */
		contactDetails: boolean;
		html: string;
		failed: {
			body: string;
			hash: string;
			problem: 'done' | 'changed' | 'empty' | 'marks' | 'too-long' | null;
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
		draft,
		hash,
		state: pageState,
		contactDetails,
		html: storedHtml,
		failed,
		saved,
		removed,
		preview
	}: Props = $props();

	const opened = $derived(draft ?? stored);
	let body = $state(untrack(() => failed?.body ?? opened));
	const dirty = $derived(body !== opened);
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
	const afterRemoval = $derived.by(() => {
		const stays = slug === 'contact' && contactDetails;
		return [
			locale !== defaultLocale
				? m.admin_page_remove_else({ language: languageName[defaultLocale]() })
				: stays
					? ''
					: m.admin_page_remove_none(),
			slug === 'terms' || slug === 'privacy' ? m.admin_page_remove_checkout() : '',
			stays ? m.admin_page_remove_contact() : ''
		]
			.filter(Boolean)
			.join(' ');
	});
	// Said until something is typed.
	const empty = $derived(failed?.problem === 'empty' && isBlank(body));
	const marks = $derived(failed?.problem === 'marks' ? marksIn(body) : []);
</script>

<a href={resolve('/admin/settings/pages')} class="link inline-flex min-h-11 items-center">
	{m.admin_settings_pages()}
</a>
<h1 class="text-2xl font-bold tracking-tight wrap-anywhere">{pageName[slug]()}: {language}</h1>

<p role="status" tabindex="-1" data-saved class="mt-2 font-semibold text-brand-800">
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
			{#if draft}<p id="body-draft" class="font-semibold">{m.admin_page_draft()}</p>{/if}
			<div>
				<label for="body" class="label">{m.admin_page_text()}</label>
				<textarea
					id="body"
					name="body"
					rows="16"
					class="field py-2"
					lang={locale}
					aria-invalid={empty || marks.length || length > maxPageLength ? 'true' : undefined}
					aria-describedby="body-help{draft ? ' body-draft' : ''}{empty || marks.length
						? ' body-error'
						: ''}"
					oninput={followTyping}
					bind:value={body}></textarea>
				<p id="body-help" class="mt-1.5 text-sm wrap-anywhere text-muted">
					{m.admin_page_help()}
				</p>
				{#if empty}
					<p id="body-error" class="error">{m.admin_page_empty()}</p>
				{:else if marks.length}
					<p id="body-error" role="alert" class="error wrap-anywhere">
						{m.admin_page_marks({ marks: marks.join(', ') })}
					</p>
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
		<EditorForm
			dirty={false}
			discards
			multipart
			action="?/remove"
			class="card grid justify-items-start gap-3 p-4"
		>
			{#snippet children(removing)}
				<input type="hidden" name="hash" value={hash} />
				<p>{afterRemoval}</p>
				{#if dirty}<p class="font-semibold">{m.admin_page_remove_unsaved()}</p>{/if}
				<div><Button type="submit" disabled={removing}>{m.admin_page_remove_yes()}</Button></div>
			{/snippet}
		</EditorForm>
	</details>
{/if}
