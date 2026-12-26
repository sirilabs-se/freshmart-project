<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type {
		CategoryProblem,
		CategoryProblems,
		CategoryValues
	} from '#lib/domain/category-form.ts';
	import { slugFrom } from '#lib/domain/slug.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import ConfirmDelete from './ConfirmDelete.svelte';
	import EditorForm from './EditorForm.svelte';
	import Faults from './Faults.svelte';
	import PictureField from './PictureField.svelte';

	type Failed = {
		values?: CategoryValues;
		key?: string;
		version?: number | null;
		changed?: boolean;
		problems?: CategoryProblems;
		/** A delete that was refused. */
		hasProducts?: number;
	};

	type Props = {
		values: CategoryValues;
		key: string;
		category?: {
			id: string;
			name: string;
			version: number;
			image: string | null;
			products: number;
		};
		failed: Failed | null;
		saved?: boolean;
	};

	let { values: stored, key, category, failed, saved = false }: Props = $props();

	const original = untrack(() => JSON.stringify(stored));
	let values = $state(untrack(() => ({ ...(failed?.values ?? stored) })));
	let pictureDirty = $state(false);
	const dirty = $derived(!!failed?.values || pictureDirty || JSON.stringify(values) !== original);

	let slugTyped = untrack(() => !!values.slug && values.slug !== slugFrom(values.name));
	function named() {
		if (!category && !slugTyped) values.slug = slugFrom(values.name);
	}

	const problemText: Record<CategoryProblem, () => string> = {
		required: m.admin_product_error_required,
		'too-long': m.admin_product_error_too_long,
		slug: m.admin_product_error_slug,
		'slug-reserved': m.admin_category_error_reserved,
		'slug-taken': m.admin_category_error_taken,
		'picture-type': m.admin_product_error_picture_type,
		'picture-broken': m.admin_product_error_picture_broken,
		'picture-animated': m.admin_product_error_picture_animated,
		'picture-too-big': m.admin_product_error_picture_too_big,
		'picture-too-many-pixels': m.admin_product_error_picture_pixels
	};
	const fieldName: Record<keyof CategoryProblems, () => string> = {
		name: m.admin_product_name,
		slug: m.admin_product_slug,
		intro: m.admin_category_intro,
		picture: m.admin_product_picture
	};
	const errorOf = (field: keyof CategoryProblems) => {
		const problem = failed?.problems?.[field];
		return problem && problemText[problem]();
	};
	const faults = $derived(
		(Object.keys(failed?.problems ?? {}) as (keyof CategoryProblems)[]).map((field) => ({
			field,
			text: `${fieldName[field]()}: ${errorOf(field)}`
		}))
	);
</script>

<a href={resolve('/admin/categories')} class="link inline-flex min-h-11 items-center">
	{m.admin_nav_categories()}
</a>
<h1 class="text-2xl font-bold tracking-tight wrap-anywhere">
	{category?.name ?? m.admin_category_new()}
</h1>

<p role="status" tabindex="-1" data-saved class="mt-2 font-semibold text-brand-800">
	{#if saved && !failed}{m.admin_product_saved()}{/if}
</p>

{#if failed?.changed && category}
	<div role="alert" class="card mt-2 grid justify-items-start gap-2 p-4">
		<p>{m.admin_changed()}</p>
		<a
			href={resolve('/admin/categories/[id]', { id: category.id })}
			class="link"
			data-sveltekit-reload
		>
			{m.admin_product_load_newest()}
		</a>
	</div>
{:else}
	<Faults {faults} />
{/if}

<EditorForm {dirty} multipart>
	{#snippet children(busy)}
		<input type="hidden" name="key" value={failed?.key ?? key} />
		{#if category}
			<input type="hidden" name="version" value={failed?.version ?? category.version} />
		{/if}
		<div class="card grid gap-4 p-4">
			<Field
				label={m.admin_product_name()}
				name="name"
				autocomplete="off"
				error={errorOf('name')}
				oninput={named}
				bind:value={values.name}
			/>
			<Field
				label={m.admin_product_slug()}
				name="slug"
				autocomplete="off"
				autocapitalize="none"
				spellcheck="false"
				readonly={!!category}
				hint={category ? m.admin_category_slug_fixed() : m.admin_category_slug_hint()}
				error={errorOf('slug')}
				oninput={() => (slugTyped = true)}
				bind:value={values.slug}
			/>
			<div>
				<label for="intro" class="label">{m.admin_category_intro()}</label>
				<textarea
					id="intro"
					name="intro"
					rows="3"
					class="field py-2"
					aria-invalid={failed?.problems?.intro ? 'true' : undefined}
					aria-describedby={failed?.problems?.intro ? 'intro-error' : undefined}
					bind:value={values.intro}></textarea>
				{#if failed?.problems?.intro}<p id="intro-error" class="error">{errorOf('intro')}</p>{/if}
			</div>
		</div>
		<PictureField
			current={category?.image ?? null}
			removable
			error={errorOf('picture')}
			bind:dirty={pictureDirty}
		/>
		<div><Button type="submit" disabled={busy}>{m.admin_product_save()}</Button></div>
	{/snippet}
</EditorForm>

{#if category}
	{#if failed?.hasProducts || category.products}
		<p class="mt-6" role={failed?.hasProducts ? 'alert' : undefined}>
			{m.admin_category_has_products({ count: failed?.hasProducts ?? category.products })}
		</p>
	{:else}
		<ConfirmDelete question={m.admin_category_delete_ask()} />
	{/if}
{/if}
