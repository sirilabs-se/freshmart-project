<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { listSearch, pageSize, sortChoices, type ListQuery } from '#lib/domain/product-list.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';
	import Panel from '#lib/ui/Panel.svelte';
	import type { ProductList, Shop } from '../types.ts';
	import Filters from './Filters.svelte';
	import ProductCard from './ProductCard.svelte';

	let { shop, list }: { shop: Shop; list: ProductList } = $props();
	const uid = $props.id();
	const formId = `${uid}-filters`;

	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);
	const searched = $derived(list.query.q);
	const title = $derived(
		searched !== undefined
			? searched
				? m.results_for({ query: searched })
				: m.all_products()
			: (list.category?.name ?? (list.slug === 'organic' ? m.organic() : m.weekly_deals()))
	);
	const titleLang = $derived(list.category ? storeLang : undefined);
	const intro = $derived(
		searched !== undefined
			? null
			: list.category
				? list.category.intro
				: list.slug === 'organic'
					? m.organic_intro()
					: m.deals_intro()
	);
	const count = $derived(
		list.total === 1 ? m.product_count_one() : m.product_count({ count: String(list.total) })
	);

	let panelOpen = $state(false);
	let heading: HTMLHeadingElement;
	let grid = $state<HTMLUListElement>();
	let chips = $state<HTMLDivElement>();
	// Another category is another page: close its panel. A derived value, so that the effect runs
	// only when the path changes, not on every filter.
	const path = $derived(list.path);
	$effect(() => {
		void path;
		panelOpen = false;
	});

	/** The page's address with these filters. */
	const address = (query: ListQuery) =>
		(query.q === undefined
			? resolve('/(shop)/c/[category]', { category: list.slug })
			: resolve('/(shop)/search')) + listSearch(query);

	/** Shows the list for `query` without moving the page or the focus. */
	async function show(query: ListQuery, slider = false) {
		// Slider changes in a row share one step of the history, or the back button would go back
		// one krona at a time.
		const replace = slider && !!page.state.priceSlider;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- address() resolves
		await goto(address(query), { reset: false, replace, state: { priceSlider: slider } });
		await tick();
	}

	function filtered(form: HTMLFormElement, slider: boolean) {
		const data = new FormData(form);
		const max = Number(data.get('max') || NaN);
		void show(
			{
				q: list.query.q,
				types: data.getAll('type').map(String),
				organic: data.has('organic'),
				swedish: data.has('swedish'),
				offer: data.has('offer'),
				max: max < list.options.maxLimit ? max : null,
				sort: list.query.sort,
				show: pageSize
			},
			slider
		);
	}

	const cleared = $derived<ListQuery>({
		...list.query,
		types: [],
		organic: false,
		swedish: false,
		offer: false,
		max: null,
		show: pageSize
	});

	/** One chip per filter that is on, with the filters that are left without it. */
	const active = $derived.by(() => {
		const query = { ...list.query, show: pageSize };
		const found: { key: string; label: string; lang?: string; without: ListQuery }[] =
			query.types.map((type) => ({
				key: `type:${type}`,
				label: type,
				lang: storeLang,
				without: { ...query, types: query.types.filter((each) => each !== type) }
			}));
		if (query.organic)
			found.push({ key: 'organic', label: m.organic(), without: { ...query, organic: false } });
		if (query.swedish)
			found.push({
				key: 'swedish',
				label: m.filter_swedish(),
				without: { ...query, swedish: false }
			});
		if (query.offer)
			found.push({ key: 'offer', label: m.filter_offer(), without: { ...query, offer: false } });
		if (query.max !== null)
			found.push({
				key: 'max',
				label: m.up_to({
					amount: formatAmount(query.max * 100, getLocale(), { trimZeros: true })
				}),
				without: { ...query, max: null }
			});
		return found;
	});

	/** True for a plain click or Enter, not one that opens a new tab or window. */
	const plain = (event: MouseEvent) =>
		event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

	// The clicked link goes away, so the focus is moved to what is left.
	async function remove(event: MouseEvent, query: ListQuery) {
		if (!plain(event)) return;
		event.preventDefault();
		await show(query);
		(chips?.querySelector('a') ?? heading).focus({ preventScroll: true });
	}

	async function clear(event: MouseEvent) {
		if (!plain(event)) return;
		event.preventDefault();
		await show(cleared);
		heading.focus();
	}

	async function more(event: MouseEvent) {
		if (!plain(event)) return;
		event.preventDefault();
		const first = list.products.length;
		await show({ ...list.query, show: list.query.show + pageSize });
		grid?.children[first]?.querySelector('a')?.focus();
	}

	const sortNames = $derived({
		match: m.sort_match(),
		popular: m.sort_popular(),
		name: m.sort_name(),
		price: m.sort_price(),
		'price-desc': m.sort_price_desc()
	});
</script>

<svelte:head>
	<title>{title} | {shop.name}</title>
</svelte:head>

<div class="shell pt-4 lg:pt-6">
	<nav aria-label={m.breadcrumb()} class="text-sm text-muted">
		<ol class="flex min-w-0 items-center gap-2">
			<li>
				<a
					href={resolve('/(shop)')}
					class="inline-flex min-h-11 items-center underline-offset-4 hover:text-brand-800 hover:underline"
				>
					{m.home_title()}
				</a>
			</li>
			<li aria-hidden="true">/</li>
			<li aria-current="page" class="min-w-0 truncate" lang={titleLang}>{title}</li>
		</ol>
	</nav>

	<h1
		bind:this={heading}
		tabindex="-1"
		class="text-3xl font-bold tracking-tight wrap-anywhere sm:text-4xl"
		lang={titleLang}
	>
		{title}
	</h1>
	{#if intro}
		<p class="mt-2 max-w-prose wrap-anywhere text-muted" lang={titleLang}>{intro}</p>
	{/if}

	{#if list.all === 0 && searched}
		<div class="mt-8 rounded-card border border-line bg-white px-6 py-16 text-center">
			<p class="text-xl font-bold wrap-anywhere">{m.nothing_found({ query: searched })}</p>
			<p class="mt-2 text-muted">{m.nothing_found_text()}</p>
			{#if shop.categories[0]}
				<a
					href={resolve('/(shop)/c/[category]', { category: shop.categories[0].slug })}
					class="btn btn-primary mt-6 max-w-full"
				>
					<span class="min-w-0 wrap-anywhere" lang={storeLang}>{shop.categories[0].name}</span>
				</a>
			{/if}
		</div>
	{:else if list.all === 0}
		<p
			class="mt-8 rounded-card border border-line bg-white px-6 py-16 text-center text-xl font-bold"
		>
			{m.no_products()}
		</p>
	{:else}
		<div class="mt-6 grid grid-cols-1 gap-x-10 gap-y-6 lg:mt-8 lg:grid-cols-[14rem_1fr]">
			<!-- Without JavaScript the panel cannot open: the filters are above the list. -->
			<aside aria-label={m.filters()} class="filter-aside hidden min-w-0 lg:block">
				<Filters id={formId} {list} {storeLang} onchange={filtered} />
			</aside>

			<section aria-label={m.products()} class="min-w-0">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<p role="status" class="w-full font-semibold sm:w-auto">{count}</p>
					<div class="flex w-full gap-3 sm:w-auto">
						<button
							type="button"
							class="filter-button btn btn-secondary grow lg:hidden!"
							aria-haspopup="dialog"
							onclick={() => (panelOpen = true)}
						>
							<Icon name="filter" class="size-5" />
							{m.filters()}{active.length ? ` (${active.length})` : ''}
						</button>
						<label for="{uid}-sort" class="sr-only">{m.sort_label()}</label>
						<div class="relative grow">
							<!-- Part of the filter form, so it is sent with it without JavaScript. -->
							<select
								id="{uid}-sort"
								name="sort"
								form={formId}
								value={list.query.sort}
								onchange={(event) =>
									show({
										...list.query,
										sort: event.currentTarget.value as ListQuery['sort'],
										show: pageSize
									})}
								class="field appearance-none pr-10"
							>
								{#each sortChoices(list.query) as order (order)}
									<option value={order} selected={order === list.query.sort}>
										{sortNames[order]}
									</option>
								{/each}
							</select>
							<Icon name="down" class="pointer-events-none absolute top-3 right-3 size-5" />
						</div>
					</div>
				</div>

				{#if active.length}
					<div bind:this={chips} class="mt-3 flex flex-wrap items-center gap-2">
						<!-- eslint-disable svelte/no-navigation-without-resolve -- address() resolves -->
						{#each active as chip (chip.key)}
							<a
								href={address(chip.without)}
								aria-label="{m.remove_filter()}: {chip.label}"
								onclick={(event) => remove(event, chip.without)}
								class="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-brand-200 bg-white pr-3 pl-4 text-sm font-semibold text-brand-800 transition duration-200 hover:bg-brand-100 active:scale-95"
							>
								<span class="min-w-0 wrap-anywhere" lang={chip.lang}>{chip.label}</span>
								<Icon name="close" class="size-4 shrink-0" />
							</a>
						{/each}
						<a
							href={address(cleared)}
							onclick={clear}
							class="link inline-flex min-h-11 items-center px-2 text-sm"
						>
							{m.clear_all()}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</div>
				{/if}

				<h2 class="sr-only">{m.products()}</h2>
				{#if list.total}
					<ul
						bind:this={grid}
						class="mt-5 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4"
					>
						{#each list.products as product, index (product.slug)}
							<li id="product-{index + 1}" class="min-w-0">
								<ProductCard {product} {storeLang} lazy={index >= 4} />
							</li>
						{/each}
					</ul>
				{:else}
					<div class="mt-6 rounded-card border border-line bg-white px-6 py-16 text-center">
						<p class="text-xl font-bold">{m.no_match()}</p>
						<p class="mt-2 text-muted">{m.no_match_text()}</p>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- address() resolves -->
						<a href={address(cleared)} onclick={clear} class="btn btn-primary mt-6">
							{m.clear_filters()}
						</a>
					</div>
				{/if}

				{#if list.products.length < list.total}
					<div class="mt-12 text-center">
						<!-- The fragment takes a browser without JavaScript to the first new product. -->
						<!-- eslint-disable svelte/no-navigation-without-resolve -- address() resolves -->
						<a
							href="{address({ ...list.query, show: list.query.show + pageSize })}#product-{list
								.products.length + 1}"
							onclick={more}
							class="btn btn-secondary"
						>
							{m.show_more()}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</div>
				{/if}
			</section>
		</div>
	{/if}
	<noscript>
		<style>
			.filter-aside {
				display: block;
			}
			.filter-button {
				display: none !important;
			}
		</style>
	</noscript>
</div>

<Panel bind:open={panelOpen} title={m.filters()} side="left">
	{#if panelOpen}
		<div class="space-y-6">
			<Filters id="{formId}-panel" {list} {storeLang} onchange={filtered} />
			<p role="status" class="sr-only">{count}</p>
			<button type="button" class="btn btn-primary w-full" onclick={() => (panelOpen = false)}>
				{m.show_count({ count })}
			</button>
		</div>
	{/if}
</Panel>
