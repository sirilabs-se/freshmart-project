<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatCountry, formatSize } from '#lib/domain/format-product.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { ProductSummary } from '../types.ts';
	import Picture from './Picture.svelte';
	import Price from './Price.svelte';

	type Props = {
		product: ProductSummary;
		/** The language of the store's own texts, when it differs from the page's. */
		storeLang?: string;
		/** A wide card, for offers. */
		wide?: boolean;
		lazy?: boolean;
	};

	let { product, storeLang, wide = false, lazy = true }: Props = $props();

	const facts = $derived(
		[
			formatSize(product.netQuantity, product.netUnit, getLocale()),
			product.originCountry && formatCountry(product.originCountry, getLocale())
		]
			.filter(Boolean)
			.join(', ')
	);
	const saving = $derived(product.offer?.savingPercent ?? null);
</script>

{#snippet badge()}
	{#if saving !== null}
		<span class="rounded-full bg-offer-400 px-2.5 py-1 text-xs font-bold text-ink">
			{m.save_percent({ percent: String(saving) })}
		</span>
	{:else if product.isOrganic}
		<span class="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">
			{m.organic()}
		</span>
	{/if}
{/snippet}

{#snippet details(size: string)}
	<h3 class="leading-snug wrap-anywhere {size}">
		<!-- The link covers the whole card. -->
		<a
			href={resolve('/(shop)/[...path]', { path: `p/${product.slug}` })}
			lang={storeLang}
			class="rounded-sm after:absolute after:inset-0"
		>
			{product.name}
		</a>
	</h3>
	<p class="mt-0.5 text-sm text-muted">{facts}</p>
	<Price {product} />
	{#if !product.isAvailable}
		<p class="mt-auto pt-3">
			<span class="inline-block rounded-control bg-tile px-3 py-2 text-sm font-semibold text-muted">
				{m.out_of_stock()}
			</span>
		</p>
	{/if}
{/snippet}

<article
	class="group relative flex h-full overflow-hidden rounded-card border border-line bg-white transition duration-300 ease-soft hover:border-brand-200 hover:shadow-card"
>
	{#if wide}
		<div class="grid min-w-0 grow grid-cols-[2fr_3fr] items-center gap-4 p-4">
			<Picture image={product.image} {lazy} class="w-full" />
			<div class="flex h-full min-w-0 flex-col">
				<p class="mb-2 w-fit empty:hidden">{@render badge()}</p>
				{@render details('text-lg font-bold')}
			</div>
		</div>
	{:else}
		<div class="flex min-w-0 grow flex-col">
			<div class="relative">
				<Picture image={product.image} {lazy} class="w-full px-4 pt-9 pb-3 sm:p-7" />
				<div class="absolute top-3 left-3">{@render badge()}</div>
			</div>
			<div class="flex grow flex-col p-3 pt-0 sm:p-4 sm:pt-0">
				{@render details('font-semibold')}
			</div>
		</div>
	{/if}
</article>
