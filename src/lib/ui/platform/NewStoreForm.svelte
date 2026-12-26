<!-- A new store and its owner's invite. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import {
		suggestedSlug,
		type NewStoreValues,
		type StoreProblems
	} from '#lib/domain/store-form.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import { createSender } from './sender.svelte.ts';

	type Answer = {
		values?: NewStoreValues & { id: string };
		problems?: StoreProblems;
		emailProblem?: 'empty' | 'invalid';
	};

	let { id, domain, form }: { id: string; domain: string; form: Answer | null } = $props();

	const given = untrack(() => form?.values);
	let name = $state(given?.name ?? '');
	let slug = $state(given?.slug ?? '');
	// Follows the name until the slug is written by hand.
	let ownSlug = $state(!!given?.slug);
	let interactive = $state(false);
	onMount(() => {
		interactive = true;
	});

	const sender = createSender();

	const nameError = $derived(
		form?.problems?.name &&
			(form.problems.name === 'required' ? m.platform_name_required() : m.platform_name_long())
	);
	const slugTexts = {
		required: m.platform_slug_required,
		slug: m.platform_slug_invalid,
		'slug-reserved': m.platform_slug_reserved,
		'slug-taken': m.platform_slug_taken
	};
	const emailError = $derived(
		form?.emailProblem && (form.emailProblem === 'empty' ? m.email_empty() : m.email_invalid())
	);
</script>

<svelte:head>
	<title>{m.platform_new_store()} | {m.platform_title()}</title>
</svelte:head>

<main class="mx-auto grid max-w-2xl gap-4 px-4 py-6">
	<a href={resolve('/platform')} class="link inline-flex min-h-11 items-center justify-self-start">
		{m.platform_back()}
	</a>
	<h1 class="text-3xl font-bold tracking-tight">{m.platform_new_store()}</h1>
	<form
		method="POST"
		action={resolve('/platform/stores/new')}
		novalidate
		class="card grid gap-4 p-5"
		{@attach enhance(sender.send)}
	>
		{#if sender.lost}
			<p role="alert" tabindex="-1" class="error">{m.platform_offline()}</p>
		{/if}
		<input type="hidden" name="id" value={form?.values?.id ?? id} />
		<Field
			label={m.platform_store_name()}
			name="name"
			autocomplete="off"
			required
			bind:value={name}
			oninput={() => {
				if (!ownSlug) slug = suggestedSlug(name);
			}}
			error={nameError}
		/>
		<div>
			<Field
				label={m.platform_slug()}
				name="slug"
				autocomplete="off"
				autocapitalize="none"
				spellcheck="false"
				bind:value={slug}
				oninput={() => (ownSlug = !!slug)}
				hint={m.platform_slug_help()}
				error={form?.problems?.slug && slugTexts[form.problems.slug]()}
			/>
			<p class="mt-1.5 text-sm wrap-anywhere">
				{m.platform_full_address({
					address: `${(interactive && slug.trim().toLowerCase()) || '…'}.${domain}`
				})}
			</p>
		</div>
		<fieldset>
			<legend class="label">{m.platform_language()}</legend>
			<div class="flex flex-wrap gap-2">
				{#each [['sv', m.language_sv()], ['en', m.language_en()]] as [value, label] (value)}
					<label class="choice">
						<input
							type="radio"
							name="locale"
							{value}
							checked={value === (form?.values?.locale ?? 'sv')}
						/>
						<span lang={value}>{label}</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<Field
			label={m.platform_owner_email()}
			name="email"
			type="email"
			autocomplete="off"
			required
			value={form?.values?.email ?? ''}
			error={emailError}
		/>
		<Button type="submit" class="w-full">{m.platform_create()}</Button>
	</form>
</main>
