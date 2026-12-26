<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatCountry, formatSize } from '#lib/domain/format-product.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { ProductSummary } from '../types.ts';
	import Badge from './Badge.svelte';
	import OutOfStock from './OutOfStock.svelte';
	import Picture from './Picture.svelte';
	import Price from './Price.svelte';
	import QuantityControl from './QuantityControl.svelte';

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
</script>

{#snippet details(size: string)}
	<h3 class="leading-snug wrap-anywhere {size}">
		<!-- The link covers the whole card. -->
		<a
			href={resolve('/(shop)/p/[slug]', { slug: product.slug })}
			lang={storeLang}
			class="rounded-sm after:absolute after:inset-0"
		>
			{product.name}
		</a>
	</h3>
	<p class="mt-0.5 text-sm text-muted">{facts}</p>
	<Price {product} />
	{#if product.isAvailable}
		<!-- Above the link that covers the card. -->
		<div class="relative z-10 mt-auto pt-3"><QuantityControl {product} /></div>
	{:else}
		<p class="mt-auto pt-3"><OutOfStock /></p>
	{/if}
{/snippet}

<article
	class="group relative flex h-full overflow-hidden rounded-card border border-line bg-white transition duration-300 ease-soft hover:border-brand-200 hover:shadow-card"
>
	{#if wide}
		<div class="grid min-w-0 grow grid-cols-[2fr_3fr] items-center gap-4 p-4">
			<Picture image={product.image} {lazy} sizes="(min-width: 768px) 280px, 50vw" class="w-full" />
			<div class="flex h-full min-w-0 flex-col">
				<p class="mb-2 w-fit empty:hidden"><Badge {product} /></p>
				{@render details('text-lg font-bold')}
			</div>
		</div>
	{:else}
		<div class="flex min-w-0 grow flex-col">
			<div class="relative">
				<Picture
					image={product.image}
					{lazy}
					sizes="(min-width: 768px) 280px, 50vw"
					class="w-full px-4 pt-9 pb-3 sm:p-7"
				/>
				<div class="absolute top-3 left-3"><Badge {product} /></div>
			</div>
			<div class="flex grow flex-col p-3 pt-0 sm:p-4 sm:pt-0">
				{@render details('font-semibold')}
			</div>
		</div>
	{/if}
</article>
