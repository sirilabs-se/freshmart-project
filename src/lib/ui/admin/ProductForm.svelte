<script lang="ts">
	// The form of a product. Everything typed stays in `values` until it is saved.
	import { onMount, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { allergenCodes, type AllergenCode } from '#lib/domain/allergens.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { formatComparison } from '#lib/domain/format-product.ts';
	import type {
		FieldName,
		FieldProblem,
		FieldProblems,
		Missing,
		ProductValues
	} from '#lib/domain/product-form.ts';
	import { pictureLimits } from '#lib/domain/product-form.ts';
	import { smallPicture } from '#lib/ui/picture.ts';
	import { slugFrom } from '#lib/domain/slug.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';

	type Preview = {
		comparison: { amountOre: number; per: 'kg' | 'l' | 'piece' } | null;
		outlook: { beforeOre: number } | { notShown: 'no-earlier-price' | 'not-higher' } | null;
	};

	/** What a form that saved nothing sends back. */
	type Failed = {
		values: ProductValues;
		key: string;
		version: number | null;
		changed: boolean;
		problems: FieldProblems;
		missing: Missing[];
		preview: Preview;
	};

	type Props = {
		values: ProductValues;
		categories: { id: string; name: string }[];
		preview: Preview;
		failed: Failed | null;
		/** The random id of this form; a new product gets it as its own. */
		key: string;
		product?: {
			id: string;
			name: string;
			version: number;
			status: 'draft' | 'active' | 'archived';
			slugFixed: boolean;
			image: string | null;
		};
		saved?: string | null;
	};

	let { values: stored, categories, preview, failed, key, product, saved = null }: Props = $props();

	const copy = (from: ProductValues) => ({ ...from, allergens: [...from.allergens] });
	const original = untrack(() => JSON.stringify(stored));
	let values = $state(untrack(() => copy(failed?.values ?? stored)));

	const problems = $derived(failed?.problems ?? {});
	const missing = $derived(failed?.missing ?? []);
	const slugFixed = $derived(product?.slugFixed ?? false);
	const status = $derived(product?.status ?? 'draft');

	/** The address follows the name until someone writes another. */
	let slugTyped = untrack(() => !!values.slug && values.slug !== slugFrom(values.name));
	function named() {
		if (!slugFixed && !slugTyped) values.slug = slugFrom(values.name);
	}

	let shown = $derived(failed?.preview ?? preview);
	let typing: ReturnType<typeof setTimeout>;
	let asked = 0;
	function priced() {
		clearTimeout(typing);
		const ask = async () => {
			const turn = ++asked;
			const { price, offerPrice, offerFrom, offerTo, netQuantity, netUnit } = values;
			const query = new URLSearchParams({
				price,
				offerPrice,
				offerFrom,
				offerTo,
				netQuantity,
				netUnit,
				id: product?.id ?? ''
			});
			try {
				const reply = await fetch(`${resolve('/admin/products/preview')}?${query}`, {
					headers: { accept: 'application/json' },
					redirect: 'manual'
				});
				if (!reply.ok) return;
				const found = (await reply.json()) as Preview;
				if (turn === asked) shown = found;
			} catch {
				// Silent: saving shows it too.
			}
		};
		typing = setTimeout(() => void ask(), 300);
	}
	onMount(() => () => clearTimeout(typing));

	/** The chosen file as it looks, before it is saved. */
	let chosen = $state<string | null>(null);
	let tooBig = $state(false);
	let remove = $state(false);
	function choose(input: HTMLInputElement) {
		if (chosen) URL.revokeObjectURL(chosen);
		const file = input.files?.[0];
		tooBig = !!file && file.size > pictureLimits.bytes;
		// Not sent: the server would refuse the whole request.
		if (tooBig) input.value = '';
		chosen = file && !tooBig ? URL.createObjectURL(file) : null;
	}

	let busy = $state(false);
	let trouble = $state<'offline' | 'signed-out' | null>(null);
	let leaving = false;
	beforeNavigate(({ type, cancel }) => {
		const dirty = !!failed || !!chosen || remove || JSON.stringify(values) !== original;
		if (leaving || !dirty) return;
		// Leaving the site: the browser asks in its own words.
		if (type === 'leave' || !confirm(m.admin_product_leave())) cancel();
	});

	const send: SubmitFunction = ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		trouble = null;
		return async ({ result, update }) => {
			busy = false;
			// What was typed stays on the page when nothing could be sent, or nobody is signed in.
			if (result.type === 'error') trouble = 'offline';
			else if (result.type === 'redirect' && result.location.startsWith('/login'))
				trouble = 'signed-out';
			else {
				leaving = result.type === 'redirect';
				await update({ reset: false });
				leaving = false;
			}
		};
	};

	const problemText: Record<FieldProblem, () => string> = {
		required: m.admin_product_error_required,
		'too-long': m.admin_product_error_too_long,
		slug: m.admin_product_error_slug,
		'slug-taken': m.admin_product_error_slug_taken,
		'slug-fixed': m.admin_product_error_slug_fixed,
		allergens: m.admin_product_error_allergens,
		country: m.admin_product_error_country,
		quantity: m.admin_product_error_quantity,
		unit: m.admin_product_error_unit,
		amount: m.admin_product_error_amount,
		'offer-incomplete': m.admin_product_error_offer_incomplete,
		'offer-not-below': m.admin_product_error_offer_not_below,
		'offer-starts-before-today': m.admin_product_error_offer_before_today,
		'offer-ends-before-start': m.admin_product_error_offer_order,
		'offer-ends-before-today': m.admin_product_error_offer_past,
		'offer-keeps-first-day': m.admin_product_error_offer_first_day,
		'picture-type': m.admin_product_error_picture_type,
		'picture-broken': m.admin_product_error_picture_broken,
		'picture-animated': m.admin_product_error_picture_animated,
		'picture-too-big': m.admin_product_error_picture_too_big,
		'picture-too-many-pixels': m.admin_product_error_picture_pixels,
		'picture-published': m.admin_product_error_picture_published
	};
	const fieldName: Record<FieldName, () => string> = {
		name: m.admin_product_name,
		slug: m.admin_product_slug,
		categoryId: m.admin_product_category,
		type: m.admin_product_type,
		description: m.admin_product_description,
		storage: m.admin_product_storage,
		ingredients: m.admin_product_ingredients,
		allergens: m.admin_product_allergens,
		originCountry: m.admin_product_origin,
		netQuantity: m.admin_product_quantity,
		netUnit: m.admin_product_unit,
		vatClass: m.admin_product_goods,
		price: m.admin_product_price_kr,
		offerPrice: m.admin_product_offer_price,
		offerFrom: m.admin_product_offer_from,
		offerTo: m.admin_product_offer_to,
		picture: m.admin_product_picture
	};
	const missingText: Record<Missing, () => string> = {
		price: m.admin_product_missing_price,
		quantity: m.admin_product_missing_quantity,
		allergens: m.admin_product_missing_allergens,
		ingredients: m.admin_product_missing_ingredients,
		picture: m.admin_product_missing_picture
	};
	const missingField: Record<Missing, FieldName> = {
		price: 'price',
		quantity: 'netQuantity',
		allergens: 'allergens',
		ingredients: 'ingredients',
		picture: 'picture'
	};
	const allergenName: Record<AllergenCode, () => string> = {
		gluten: m.allergen_gluten,
		crustaceans: m.allergen_crustaceans,
		eggs: m.allergen_eggs,
		fish: m.allergen_fish,
		peanuts: m.allergen_peanuts,
		soy: m.allergen_soy,
		milk: m.allergen_milk,
		nuts: m.allergen_nuts,
		celery: m.allergen_celery,
		mustard: m.allergen_mustard,
		sesame: m.allergen_sesame,
		sulphites: m.allergen_sulphites,
		lupin: m.allergen_lupin,
		molluscs: m.allergen_molluscs
	};
	const savedText: Record<string, () => string> = {
		save: m.admin_product_saved,
		publish: m.admin_product_published,
		archive: m.admin_product_archived_now,
		restore: m.admin_product_restored
	};

	const errorOf = (field: FieldName) => {
		const problem = problems[field];
		return problem && problemText[problem]();
	};
	/** For the fields that are not a Field. */
	const faulty = (field: FieldName) => ({
		'aria-invalid': problems[field] ? ('true' as const) : undefined,
		'aria-describedby': problems[field] ? `${field}-error` : undefined
	});
	const faults = $derived([
		...(Object.keys(problems) as FieldName[]).map((field) => ({
			field,
			text: `${fieldName[field]()}: ${errorOf(field)}`
		})),
		...missing.map((item) => ({ field: missingField[item], text: missingText[item]() }))
	]);
	const statusName = {
		draft: m.admin_product_draft,
		active: m.admin_product_active,
		archived: m.admin_product_archived
	};
	const amount = (ore: number) => formatAmount(ore, getLocale());
</script>

{#snippet fault(field: FieldName)}
	{#if problems[field]}
		<p id="{field}-error" class="error">{errorOf(field)}</p>
	{/if}
{/snippet}

{#snippet area(field: 'description' | 'ingredients' | 'storage', hint?: string)}
	<div>
		<label for={field} class="label">{fieldName[field]()}</label>
		<textarea
			id={field}
			name={field}
			rows="3"
			class="field py-2"
			aria-invalid={problems[field] ? 'true' : undefined}
			aria-describedby={[hint && `${field}-hint`, problems[field] && `${field}-error`]
				.filter(Boolean)
				.join(' ') || undefined}
			bind:value={values[field]}></textarea>
		{#if hint}<p id="{field}-hint" class="mt-1.5 text-sm text-muted">{hint}</p>{/if}
		{@render fault(field)}
	</div>
{/snippet}

{#snippet check(name: 'isOrganic' | 'isFeatured' | 'isSingleIngredient', label: string)}
	<label class="flex min-h-11 items-center gap-3">
		<input type="checkbox" {name} class="size-5 shrink-0" bind:checked={values[name]} />
		{label}
	</label>
{/snippet}

<a href={resolve('/admin/products')} class="link inline-flex min-h-11 items-center">
	{m.admin_nav_products()}
</a>
<div class="flex flex-wrap items-center gap-3">
	{#if product?.image}
		<img
			src={smallPicture(product.image)}
			alt=""
			class="size-16 rounded-control bg-white object-contain"
		/>
	{/if}
	<h1 class="min-w-0 text-2xl font-bold tracking-tight wrap-anywhere">
		{product?.name ?? m.admin_product_new()}
	</h1>
	<span class="rounded-full bg-white px-3 py-1 text-sm font-semibold ring-1 ring-line ring-inset">
		{statusName[status]()}
	</span>
</div>

<p role="status" class="mt-2 font-semibold text-brand-800">
	{#if saved && !failed && savedText[saved]}{savedText[saved]()}{/if}
</p>

{#if failed?.changed}
	<div role="alert" class="card mt-2 grid justify-items-start gap-2 p-4">
		<p>{m.admin_product_changed()}</p>
		{#if product}
			<!-- A full load: the fields are read again. -->
			<a
				href={resolve('/admin/products/[id]', { id: product.id })}
				class="link"
				data-sveltekit-reload
			>
				{m.admin_product_load_newest()}
			</a>
		{/if}
	</div>
{:else if faults.length}
	<div role="alert" class="card mt-2 p-4">
		<p class="font-semibold">{m.admin_product_not_saved()}</p>
		<ul class="mt-1 list-disc pl-5">
			{#each faults as item (item.text)}
				<li><a href="#{item.field}" class="link">{item.text}</a></li>
			{/each}
		</ul>
	</div>
{/if}

<form
	method="POST"
	action="?/save"
	enctype="multipart/form-data"
	novalidate
	class="mt-4 grid max-w-3xl gap-4"
	{@attach enhance(send)}
>
	<input type="hidden" name="key" value={failed?.key ?? key} />
	{#if product}
		<input type="hidden" name="version" value={failed?.version ?? product.version} />
	{/if}

	<fieldset class="card grid min-w-0 gap-4 p-4">
		<legend class="float-left w-full text-lg font-bold">{m.admin_product_basics()}</legend>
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
			readonly={slugFixed}
			hint={slugFixed ? m.admin_product_slug_fixed() : m.admin_product_slug_hint()}
			error={errorOf('slug')}
			oninput={() => (slugTyped = true)}
			bind:value={values.slug}
		/>
		<div>
			<label for="categoryId" class="label">{m.admin_product_category()}</label>
			<select
				id="categoryId"
				name="categoryId"
				class="field"
				{...faulty('categoryId')}
				bind:value={values.categoryId}
			>
				<option value="">{m.admin_product_choose()}</option>
				{#each categories as category (category.id)}
					<option value={category.id}>{category.name}</option>
				{/each}
			</select>
			{@render fault('categoryId')}
		</div>
		<Field
			label={m.admin_product_type()}
			name="type"
			error={errorOf('type')}
			bind:value={values.type}
		/>
		{@render area('description')}
		<fieldset id="vatClass" class="flex flex-wrap gap-x-6">
			<legend class="label">{m.admin_product_goods()}</legend>
			<label class="flex min-h-11 items-center gap-2">
				<input type="radio" name="vatClass" value="food" bind:group={values.vatClass} />
				{m.admin_product_food()}
			</label>
			<label class="flex min-h-11 items-center gap-2">
				<input type="radio" name="vatClass" value="standard" bind:group={values.vatClass} />
				{m.admin_product_other()}
			</label>
		</fieldset>
		<div class="flex flex-wrap gap-x-6">
			{@render check('isOrganic', m.admin_product_organic())}
			{@render check('isFeatured', m.admin_product_featured())}
		</div>
	</fieldset>

	<fieldset class="card grid min-w-0 gap-4 p-4">
		<legend class="float-left w-full text-lg font-bold">{m.admin_product_contents()}</legend>
		<div class="grid gap-4 sm:grid-cols-2">
			<Field
				label={m.admin_product_quantity()}
				name="netQuantity"
				inputmode="numeric"
				error={errorOf('netQuantity')}
				oninput={priced}
				bind:value={values.netQuantity}
			/>
			<div>
				<label for="netUnit" class="label">{m.admin_product_unit()}</label>
				<select
					id="netUnit"
					name="netUnit"
					class="field"
					{...faulty('netUnit')}
					onchange={priced}
					bind:value={values.netUnit}
				>
					<option value="">{m.admin_product_choose()}</option>
					<option value="g">g</option>
					<option value="ml">ml</option>
					<option value="piece">{m.admin_product_pieces()}</option>
				</select>
				{@render fault('netUnit')}
			</div>
		</div>
		{@render area('ingredients', m.admin_product_ingredients_hint())}
		{@render check('isSingleIngredient', m.admin_product_single())}
		<fieldset
			id="allergens"
			tabindex="-1"
			aria-describedby={problems.allergens ? 'allergens-error' : undefined}
		>
			<legend class="label">{m.admin_product_allergens()}</legend>
			<div class="grid sm:grid-cols-2">
				{#each allergenCodes as code (code)}
					<label class="flex min-h-11 items-center gap-3">
						<input
							type="checkbox"
							name="allergens"
							value={code}
							class="size-5 shrink-0"
							bind:group={values.allergens}
						/>
						{allergenName[code]()}
					</label>
				{/each}
				<label class="flex min-h-11 items-center gap-3 font-semibold">
					<input
						type="checkbox"
						name="noAllergens"
						class="size-5 shrink-0"
						bind:checked={values.noAllergens}
					/>
					{m.admin_product_no_allergens()}
				</label>
			</div>
			{@render fault('allergens')}
		</fieldset>
		<Field
			label={m.admin_product_origin()}
			name="originCountry"
			autocapitalize="characters"
			hint={m.admin_product_origin_hint()}
			error={errorOf('originCountry')}
			bind:value={values.originCountry}
		/>
		{@render area('storage')}
	</fieldset>

	<fieldset class="card grid min-w-0 gap-4 p-4">
		<legend class="float-left w-full text-lg font-bold">{m.admin_product_price()}</legend>
		<div class="grid gap-4 sm:grid-cols-2">
			<Field
				label={m.admin_product_price_kr()}
				name="price"
				inputmode="decimal"
				error={errorOf('price')}
				oninput={priced}
				bind:value={values.price}
			/>
			<Field
				label={m.admin_product_offer_price()}
				name="offerPrice"
				inputmode="decimal"
				error={errorOf('offerPrice')}
				oninput={priced}
				bind:value={values.offerPrice}
			/>
			<Field
				label={m.admin_product_offer_from()}
				name="offerFrom"
				type="date"
				error={errorOf('offerFrom')}
				oninput={priced}
				bind:value={values.offerFrom}
			/>
			<Field
				label={m.admin_product_offer_to()}
				name="offerTo"
				type="date"
				error={errorOf('offerTo')}
				oninput={priced}
				bind:value={values.offerTo}
			/>
		</div>
		<div aria-live="polite" class="text-sm text-muted">
			{#if shown.comparison}
				<p>
					{m.admin_product_comparison({
						price: formatComparison(shown.comparison, getLocale())
					})}
				</p>
			{/if}
			{#if shown.outlook}
				<p>
					{'beforeOre' in shown.outlook
						? m.admin_product_before({ price: amount(shown.outlook.beforeOre) })
						: shown.outlook.notShown === 'not-higher'
							? m.admin_product_not_higher()
							: m.admin_product_no_earlier()}
				</p>
			{/if}
		</div>
	</fieldset>

	<fieldset class="card grid min-w-0 gap-3 p-4">
		<legend class="float-left w-full text-lg font-bold">{m.admin_product_picture()}</legend>
		{#if chosen ?? product?.image}
			<img
				src={chosen ?? smallPicture(product!.image!)}
				alt={chosen ? m.admin_product_picture_chosen() : m.admin_product_picture_current()}
				width="200"
				height="200"
				class="size-50 max-w-full rounded-control bg-tile object-contain"
			/>
		{:else if status === 'active'}
			<p>{m.admin_product_picture_missing()}</p>
		{/if}
		<div>
			<label for="picture" class="label">
				{product?.image ? m.admin_product_picture_replace() : m.admin_product_picture_choose()}
			</label>
			<input
				id="picture"
				type="file"
				name="picture"
				accept="image/jpeg,image/png,image/webp"
				class="min-h-11 w-full min-w-0 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-control file:bg-white file:px-4 file:font-semibold file:text-brand-800"
				aria-invalid={problems.picture || tooBig ? 'true' : undefined}
				aria-describedby="picture-hint{problems.picture || tooBig ? ' picture-error' : ''}"
				onchange={(event) => choose(event.currentTarget)}
			/>
			<p id="picture-hint" class="mt-1.5 text-sm text-muted">{m.admin_product_picture_hint()}</p>
			{#if tooBig}
				<p id="picture-error" class="error" role="alert">
					{m.admin_product_error_picture_too_big()}
				</p>
			{:else}
				{@render fault('picture')}
			{/if}
		</div>
		{#if product?.image && status !== 'active'}
			<label class="flex min-h-11 items-center gap-3">
				<input type="checkbox" name="removePicture" class="size-5 shrink-0" bind:checked={remove} />
				{m.admin_product_picture_remove()}
			</label>
		{/if}
	</fieldset>

	{#if trouble}
		<div role="alert" class="card grid justify-items-start gap-2 p-4">
			{#if trouble === 'offline'}
				<p>{m.admin_product_offline()}</p>
			{:else}
				<p>{m.admin_product_signed_out()}</p>
				<a href={resolve('/(shop)/login')} target="_blank" class="link">
					{m.admin_product_sign_in()}
				</a>
			{/if}
		</div>
	{/if}

	<div class="flex flex-wrap items-start gap-3">
		<!-- First, so that the Enter key saves. -->
		<Button type="submit" disabled={busy}>{m.admin_product_save()}</Button>
		{#if status === 'draft'}
			<Button type="submit" variant="soft" formaction="?/publish" disabled={busy}>
				{m.admin_product_publish()}
			</Button>
		{:else if status === 'archived'}
			<Button type="submit" variant="soft" formaction="?/restore" disabled={busy}>
				{m.admin_product_restore()}
			</Button>
		{/if}
		{#if product && status !== 'archived'}
			<details class="ml-auto">
				<summary class="btn btn-secondary cursor-pointer list-none">
					{m.admin_product_archive()}
				</summary>
				<div class="card mt-2 grid max-w-sm justify-items-start gap-3 p-4">
					<p>{m.admin_product_archive_ask()}</p>
					<Button type="submit" variant="secondary" formaction="?/archive" disabled={busy}>
						{m.admin_product_archive_yes()}
					</Button>
				</div>
			</details>
		{/if}
	</div>
</form>
