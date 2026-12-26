<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/domain/format-date.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';
	import type { HomeContent, Shop } from '../types.ts';
	import { deliveryFacts } from './delivery-facts.ts';
	import FirstOrderOffer from './FirstOrderOffer.svelte';
	import OrderAgain from './OrderAgain.svelte';
	import Picture from './Picture.svelte';
	import ProductCard from './ProductCard.svelte';

	type Props = { shop: Shop; content: HomeContent; accountDeleted: boolean };

	let { shop, content, accountDeleted }: Props = $props();

	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);
	const hasDeals = $derived(content.deals.length > 0);
	const firstCategory = $derived(shop.categories[0]);
	// Pictures from the page's own products, for the welcome block.
	const welcomePictures = $derived(
		[...new Set([...content.featured, ...content.deals].flatMap((p) => p.image ?? []))].slice(0, 6)
	);

	const facts = $derived(deliveryFacts(shop, storeLang));
</script>

{#snippet heading(id: string, title: string)}
	<h2 {id} class="text-2xl font-bold tracking-tight">{title}</h2>
{/snippet}

<div class="shell space-y-12 pt-6 lg:space-y-16 lg:pt-8">
	{#if accountDeleted}
		<p role="status" class="card flex items-center gap-3 p-4 font-medium">
			<Icon name="check" class="size-5 shrink-0 text-brand-600" />{m.account_deleted()}
		</p>
	{/if}

	<section
		aria-labelledby="welcome"
		class="grid items-center overflow-hidden rounded-card bg-brand-800 text-white [&_:focus-visible]:outline-white {welcomePictures.length
			? 'lg:grid-cols-2'
			: ''}"
	>
		<div class="min-w-0 p-6 sm:p-10 lg:p-14">
			<h1 id="welcome" class="text-4xl font-bold tracking-tight wrap-anywhere sm:text-5xl">
				{m.welcome_title()}
			</h1>
			{#if shop.tagline}
				<p class="mt-4 max-w-prose text-lg wrap-anywhere text-brand-100" lang={storeLang}>
					{shop.tagline}
				</p>
			{/if}
			<div class="mt-8 flex flex-wrap gap-3">
				{#if firstCategory}
					<a
						href={resolve('/(shop)/c/[category]', { category: firstCategory.slug })}
						class="btn bg-white text-brand-800 hover:bg-brand-100"
					>
						{m.shop_now()}
					</a>
				{/if}
				{#if hasDeals}
					<a
						href={resolve('/(shop)/c/[category]', { category: 'deals' })}
						class="btn border border-white text-white hover:bg-brand-700"
					>
						{m.view_deals()}
					</a>
				{/if}
			</div>
		</div>
		{#if welcomePictures.length}
			<div class="hidden grid-cols-3 gap-2 p-8 lg:grid" aria-hidden="true">
				{#each welcomePictures as image (image)}
					<Picture {image} lazy={false} sizes="(min-width: 1024px) 300px, 50vw" class="w-full" />
				{/each}
			</div>
		{/if}
	</section>

	<ul class="grid gap-5 sm:grid-cols-3">
		{#each facts as fact (fact.icon)}
			<li class="flex min-w-0 items-center gap-4">
				<span
					class="grid size-12 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-800"
				>
					<Icon name={fact.icon} />
				</span>
				<span class="min-w-0 wrap-anywhere">
					<span class="block font-bold">{fact.title}</span>
					{#if fact.text}<span class="text-sm text-muted" lang={fact.lang}>{fact.text}</span>{/if}
				</span>
			</li>
		{/each}
	</ul>

	{#if content.tiles.length}
		<section aria-labelledby="categories">
			<div class="mb-5">{@render heading('categories', m.shop_by_category())}</div>
			<!-- Up to nine tiles fit on one row of a wide screen, as in the design. -->
			<ul
				class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 {content.tiles.length <= 9
					? 'xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none'
					: 'xl:grid-cols-9'}"
			>
				{#each content.tiles as tile (tile.slug)}
					<li class="min-w-0 max-sm:[&:last-child:nth-child(odd)]:col-span-2">
						<a
							href={resolve('/(shop)/c/[category]', { category: tile.slug })}
							class="flex h-full items-center gap-2 rounded-card border border-line bg-white p-2.5 text-sm leading-tight font-semibold transition duration-300 ease-soft hover:border-brand-200 hover:shadow-card active:scale-[0.98] sm:flex-col sm:p-4 sm:text-center"
						>
							<Picture image={tile.image} class="size-12 shrink-0 sm:size-16" />
							<span class="min-w-0 wrap-anywhere" lang={tile.name ? storeLang : undefined}>
								{tile.name ?? (tile.slug === 'organic' ? m.organic() : m.weekly_deals())}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if content.again}
		<section aria-labelledby="order-again">
			<div class="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
				<div>
					{@render heading('order-again', m.order_again())}
					<p class="mt-1 text-muted">
						{m.home_again_from({ date: formatDate(content.again.placedAt, getLocale()) })}
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-x-5 gap-y-2">
					<a
						href={resolve('/(shop)/account/orders')}
						class="link inline-flex min-h-11 items-center"
					>
						{m.home_all_orders()}
					</a>
					<OrderAgain
						number={content.again.number}
						products={content.again.productIds}
						variant="secondary"
						label={content.again.products.length === 1
							? m.home_add_one()
							: m.home_add_all({ count: content.again.products.length })}
					/>
				</div>
			</div>
			<ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 xl:grid-cols-6">
				{#each content.again.products as product (product.slug)}
					<li class="min-w-0"><ProductCard {product} {storeLang} /></li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if content.featured.length}
		<section aria-labelledby="picks">
			<div class="mb-5">{@render heading('picks', m.fresh_picks())}</div>
			<ul class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
				{#each content.featured as product (product.slug)}
					<li class="min-w-0"><ProductCard {product} {storeLang} /></li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if content.offer}
		<FirstOrderOffer offer={content.offer} />
	{/if}

	{#if hasDeals}
		<section aria-labelledby="deals">
			<div class="mb-5 flex flex-wrap items-end justify-between gap-x-6">
				{@render heading('deals', m.weekly_deals())}
				<a
					href={resolve('/(shop)/c/[category]', { category: 'deals' })}
					class="link inline-flex min-h-11 items-center"
				>
					{m.see_all_deals()}
				</a>
			</div>
			<ul class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
				{#each content.deals as product (product.slug)}
					<li class="min-w-0"><ProductCard {product} {storeLang} wide /></li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
