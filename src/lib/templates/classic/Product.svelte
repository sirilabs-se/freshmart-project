<script lang="ts">
	import { resolve } from '$app/paths';
	import type { AllergenCode } from '#lib/domain/allergens.ts';
	import { formatComparison, formatCountry, formatSize } from '#lib/domain/format-product.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';
	import type { ProductDetails, ProductSummary, Shop } from '../types.ts';
	import Badge from './Badge.svelte';
	import { deliveryFacts } from './delivery-facts.ts';
	import OutOfStock from './OutOfStock.svelte';
	import Picture from './Picture.svelte';
	import Price from './Price.svelte';
	import ProductCard from './ProductCard.svelte';
	import QuantityControl from './QuantityControl.svelte';

	type Props = { shop: Shop; product: ProductDetails; related: ProductSummary[] };

	let { shop, product, related }: Props = $props();

	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);
	const size = $derived(formatSize(product.netQuantity, product.netUnit, getLocale()));
	const country = $derived(
		product.originCountry ? formatCountry(product.originCountry, getLocale()) : null
	);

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
	const allergens = $derived(
		product.allergens &&
			(product.allergens.length
				? product.allergens.map((code) => allergenName[code]()).join(', ')
				: m.no_allergens())
	);

	/** A row without a value is left out. `lang` marks the store's own texts. */
	const rows = $derived(
		[
			{ label: m.fact_size(), value: size },
			{ label: m.fact_country(), value: country },
			{
				label: m.fact_comparison(),
				value: formatComparison(product.comparisonPrice, getLocale())
			},
			{ label: m.organic(), value: product.isOrganic ? m.yes() : m.no() },
			{ label: m.fact_storage(), value: product.storage, lang: storeLang },
			{ label: m.fact_ingredients(), value: product.ingredients, lang: storeLang },
			{ label: m.fact_allergens(), value: allergens }
		].filter((row) => row.value)
	);
	const crumb =
		'inline-flex min-h-11 items-center underline-offset-4 hover:text-brand-800 hover:underline';
</script>

<div class="shell pt-4 lg:pt-6">
	<nav aria-label={m.breadcrumb()} class="text-sm text-muted">
		<ol class="flex min-w-0 flex-wrap items-center gap-x-2">
			<li><a href={resolve('/(shop)')} class={crumb}>{m.home_title()}</a></li>
			<li aria-hidden="true">/</li>
			<li class="max-w-full min-w-0">
				<a
					href={resolve('/(shop)/c/[category]', { category: product.category.slug })}
					class="{crumb} wrap-anywhere"
					lang={storeLang}
				>
					{product.category.name}
				</a>
			</li>
			<li aria-hidden="true">/</li>
			<li aria-current="page" class="min-w-0 truncate" lang={storeLang}>{product.name}</li>
		</ol>
	</nav>

	<div class="mt-2 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-12">
		<div class="relative self-start rounded-card border border-line bg-white">
			<Picture
				image={product.image}
				lazy={false}
				sizes="(min-width: 640px) 512px, 100vw"
				class="mx-auto w-full max-w-lg p-8 sm:p-12"
			/>
			<div class="absolute top-5 left-5"><Badge {product} /></div>
		</div>

		<div class="min-w-0 lg:py-4">
			<h1 class="text-3xl font-bold tracking-tight wrap-anywhere sm:text-4xl" lang={storeLang}>
				{product.name}
			</h1>
			<p class="mt-1 text-muted">{[size, country].filter(Boolean).join(', ')}</p>
			<div class="mt-2"><Price {product} large /></div>
			{#if product.isAvailable}
				<div class="mt-4 max-w-xs">
					{#key product.id}<QuantityControl {product} />{/key}
				</div>
			{:else}
				<p class="mt-4"><OutOfStock /></p>
			{/if}
			{#if product.description}
				<p class="mt-5 max-w-prose wrap-anywhere whitespace-pre-line" lang={storeLang}>
					{product.description}
				</p>
			{/if}

			<ul class="mt-6 space-y-3 border-t border-line pt-5 text-sm">
				{#each deliveryFacts(shop, storeLang) as fact (fact.icon)}
					<li class="flex min-w-0 gap-3">
						<Icon name={fact.icon} class="size-5 shrink-0 text-brand-800" />
						<span class="min-w-0 wrap-anywhere">
							<span class="block font-semibold">{fact.title}</span>
							{#if fact.text}<span class="text-muted" lang={fact.lang}>{fact.text}</span>{/if}
						</span>
					</li>
				{/each}
			</ul>
		</div>
	</div>

	<section
		aria-labelledby="facts-title"
		class="mt-12 rounded-card border border-line bg-white p-5 sm:p-6 lg:max-w-3xl"
	>
		<h2 id="facts-title" class="mb-2 text-xl font-bold">{m.product_information()}</h2>
		<dl class="divide-y divide-line">
			{#each rows as row (row.label)}
				<div class="grid grid-cols-1 gap-x-4 py-3 sm:grid-cols-[12rem_1fr]">
					<dt class="text-muted">{row.label}</dt>
					<dd class="min-w-0 font-medium wrap-anywhere whitespace-pre-line" lang={row.lang}>
						{row.value}
					</dd>
				</div>
			{/each}
		</dl>
	</section>

	{#if related.length}
		<section aria-labelledby="related-title" class="mt-14">
			<h2 id="related-title" class="mb-5 text-2xl font-bold tracking-tight">{m.also_like()}</h2>
			<ul class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
				{#each related as other (other.slug)}
					<li class="min-w-0"><ProductCard product={other} {storeLang} /></li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
