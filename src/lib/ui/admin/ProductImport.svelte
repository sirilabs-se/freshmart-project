<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { parseAmount } from '#lib/domain/product-form.ts';
	import {
		importColumns,
		importLimits,
		type ImportedOffer,
		type PriceChange,
		type ImportResult,
		type RowFault
	} from '#lib/domain/product-import.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import EditorForm from './EditorForm.svelte';

	type Refused = { problem: string; line?: number; names?: string };

	type Props = {
		kept: {
			id: string;
			result: ImportResult | null;
			created: number;
			changed: number;
			unchanged: number;
			faulty: number;
			faults: RowFault[];
			moreFaults: number;
			prices: ({ line: number; slug: string; isNew: boolean } & PriceChange)[];
		} | null;
		gone: boolean;
		refused: Refused | null;
	};

	let { kept, gone, refused }: Props = $props();

	const refusal = (found: Refused) =>
		({
			'too-big': m.admin_import_too_big,
			empty: m.admin_import_empty,
			'not-utf8': m.admin_import_not_utf8,
			binary: m.admin_import_binary,
			'no-slug': m.admin_import_no_slug,
			'too-many-rows': m.admin_import_too_many,
			malformed: () => m.admin_import_malformed({ line: found.line ?? 1 }),
			columns: () => m.admin_import_columns_wrong({ names: found.names ?? '' })
		})[found.problem]!();

	const reasonText: Record<RowFault['reason'], () => string> = {
		required: m.admin_product_error_required,
		'too-long': m.admin_product_error_too_long,
		slug: m.admin_product_error_slug,
		'slug-taken': m.admin_product_error_slug_taken,
		'slug-fixed': m.admin_product_error_slug_fixed,
		allergens: m.admin_import_error_allergens,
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
		'picture-published': m.admin_product_error_picture_published,
		price: m.admin_product_missing_price,
		ingredients: m.admin_product_missing_ingredients,
		picture: m.admin_product_missing_picture,
		duplicate: m.admin_import_error_duplicate,
		boolean: m.admin_import_error_yes_no,
		category: m.admin_import_error_category,
		cells: m.admin_import_error_cells
	};
	const amount = (text: string) => {
		const ore = parseAmount(text);
		return ore === null ? '–' : formatAmount(ore, getLocale());
	};
	const offerText = (offer: ImportedOffer | null) =>
		offer ? `${amount(offer.price)} (${m.admin_promo_dates(offer)})` : '–';

	let tooBig = $state(false);
	function choose(input: HTMLInputElement) {
		tooBig = (input.files?.[0]?.size ?? 0) > importLimits.bytes;
		if (tooBig) input.value = '';
	}

	let importing = $state(false);
	let failed = $state(false);
	const run: SubmitFunction = ({ cancel }) => {
		if (importing) return cancel();
		importing = true;
		failed = false;
		return async ({ result, update }) => {
			importing = false;
			if (result.type === 'redirect') await update();
			else failed = true;
		};
	};
</script>

<a href={resolve('/admin/products')} class="link inline-flex min-h-11 items-center">
	{m.admin_nav_products()}
</a>
<h1 class="text-2xl font-bold tracking-tight">{m.admin_import()}</h1>

<div class="card mt-4 grid max-w-3xl justify-items-start gap-2 p-4">
	<p>{m.admin_import_about()}</p>
	<ul class="list-disc pl-5 text-sm">
		<li>{m.admin_import_about_cells()}</li>
		<li>{m.admin_import_about_values()}</li>
		<li>{m.admin_import_about_drafts()}</li>
	</ul>
	<p class="text-sm wrap-anywhere text-muted">{importColumns.join(', ')}</p>
	<!-- A file, not a page. -->
	<a
		href={resolve('/admin/products/import/template')}
		class="link inline-flex min-h-11 items-center"
		download
		data-sveltekit-reload
	>
		{m.admin_import_template()}
	</a>
</div>

{#if gone}
	<p role="alert" class="card mt-4 max-w-3xl p-4">{m.admin_import_gone()}</p>
{/if}

<EditorForm dirty={false} multipart action="?/preview">
	{#snippet children(busy)}
		<div class="card grid justify-items-start gap-3 p-4">
			<div class="w-full">
				<label for="file" class="label">{m.admin_import_file()}</label>
				<input
					id="file"
					type="file"
					name="file"
					accept=".csv,text/csv"
					class="min-h-11 w-full min-w-0 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-control file:bg-white file:px-4 file:font-semibold file:text-brand-800"
					aria-describedby={refused || tooBig ? 'file-error' : undefined}
					onchange={(event) => choose(event.currentTarget)}
				/>
				{#if tooBig || refused}
					<p id="file-error" class="error" role="alert">
						{tooBig ? m.admin_import_too_big() : refusal(refused!)}
					</p>
				{/if}
			</div>
			<Button type="submit" variant={kept ? 'secondary' : 'primary'} disabled={busy}>
				{m.admin_import_preview()}
			</Button>
		</div>
	{/snippet}
</EditorForm>

{#if kept}
	<section aria-labelledby="preview" class="mt-6 grid max-w-3xl gap-3">
		<h2 id="preview" class="text-xl font-bold">
			{kept.result ? m.admin_import_done() : m.admin_import_preview_title()}
		</h2>
		{#if kept.result}
			<div role="status" class="card p-4">
				<p>
					{m.admin_import_result({
						created: kept.result.created,
						updated: kept.result.updated,
						unchanged: kept.result.unchanged,
						faulty: kept.result.faulty
					})}
				</p>
				{#if kept.result.skipped.length}
					<p class="wrap-anywhere">
						{m.admin_import_skipped({ slugs: kept.result.skipped.join(', ') })}
					</p>
				{/if}
			</div>
		{:else}
			<p>
				{m.admin_import_counts({
					created: kept.created,
					updated: kept.changed,
					unchanged: kept.unchanged,
					faulty: kept.faulty
				})}
			</p>
		{/if}
		{#if kept.faults.length}
			<h3 class="font-bold">{m.admin_import_faults()}</h3>
			<ul class="card grid gap-1 p-4">
				{#each kept.faults as fault (`${fault.line} ${fault.column} ${fault.reason}`)}
					<li class="wrap-anywhere">
						{m.admin_import_row({ line: fault.line })}{fault.column ? `, ${fault.column}` : ''}:
						{reasonText[fault.reason]()}
					</li>
				{/each}
			</ul>
			{#if kept.moreFaults}
				<p>{m.admin_import_faults_more({ count: kept.moreFaults })}</p>
			{/if}
		{/if}
		{#if kept.prices.length}
			<h3 class="font-bold">{m.admin_import_prices()}</h3>
			<ul class="card grid gap-1 p-4">
				{#each kept.prices as row (row.line)}
					<li class="wrap-anywhere">
						{m.admin_import_row({ line: row.line })}, {row.slug}{row.isNew
							? ` (${m.admin_import_new()})`
							: ''}:
						{#if row.price}
							<span class="block">
								{m.admin_product_price_kr()}:
								{row.isNew ? '' : `${amount(row.price.before)} → `}{amount(row.price.after)}
							</span>
						{/if}
						{#if row.offer}
							<span class="block">
								{m.admin_product_offer_price()}:
								{row.isNew ? '' : `${offerText(row.offer.before)} → `}{offerText(row.offer.after)}
							</span>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if !kept.result && kept.created + kept.changed > 0}
			<form method="POST" action="?/run" {@attach enhance(run)}>
				<input type="hidden" name="id" value={kept.id} />
				<Button type="submit" disabled={importing}>{m.admin_import_run()}</Button>
			</form>
			<p role="status">{importing ? m.admin_import_running() : ''}</p>
			{#if failed}<p role="alert" class="error">{m.admin_product_offline()}</p>{/if}
		{/if}
	</section>
{/if}
