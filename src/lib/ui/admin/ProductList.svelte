<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { smallPicture } from '#lib/ui/picture.ts';
	import Message from './Message.svelte';

	type Status = 'draft' | 'active' | 'archived';

	type Product = {
		id: string;
		name: string;
		image: string | null;
		category: string;
		status: Status;
		priceOre: number | null;
		offer: { priceOre: number; from: string; to: string } | null;
		/** Null: it has no price, so it is not for sale. */
		inStock: boolean | null;
	};

	type Props = {
		owner: boolean;
		search: string;
		category: string | null;
		status: Status | null;
		page: number;
		pages: number;
		categories: { id: string; name: string }[];
		products: Product[];
	};

	let { owner, search, category, status, page, pages, categories, products }: Props = $props();

	const statusName = {
		draft: m.admin_product_draft,
		active: m.admin_product_active,
		archived: m.admin_product_archived
	};
	const statuses = Object.keys(statusName) as Status[];
	const amount = (ore: number) => formatAmount(ore, getLocale());

	/** The part of the address that says what is listed. */
	function query(to: { search?: string; category?: string; status?: string; page?: number }) {
		const wanted = { search, category: category ?? '', status: status ?? '', page: 1, ...to };
		const params = new SvelteURLSearchParams();
		if (wanted.search) params.set('q', wanted.search);
		if (wanted.category) params.set('category', wanted.category);
		if (wanted.status) params.set('status', wanted.status);
		if (wanted.page > 1) params.set('page', String(wanted.page));
		return params.toString();
	}
	const address = (to: Parameters<typeof query>[0]) => {
		const text = query(to);
		return `${resolve('/admin/products')}${text ? `?${text}` : ''}`;
	};
	const stockAction = $derived.by(() => {
		const kept = query({ page });
		return `?/stock${kept ? `&${kept}` : ''}`;
	});

	/** What is typed is the person's: the answer to an earlier search must not put it back. */
	let text = $state(untrack(() => search));
	let typing: ReturnType<typeof setTimeout>;
	const stopSearch = () => clearTimeout(typing);
	beforeNavigate(stopSearch);
	onMount(() => stopSearch);
	afterNavigate(({ type, to }) => {
		if (type === 'link' || type === 'popstate') text = to?.url.searchParams.get('q') ?? '';
	});

	function show(to: Parameters<typeof query>[0]) {
		stopSearch();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve()
		void goto(address({ search: text.trim(), ...to }), { reset: false, replace: true });
	}
	function typed() {
		stopSearch();
		typing = setTimeout(() => show({}), 300);
	}

	let failed = $state(false);
	const stock: SubmitFunction =
		({ formElement }) =>
		async ({ result, update }) => {
			failed = result.type !== 'success';
			if (result.type === 'error') return;
			const held = formElement.contains(document.activeElement);
			await update({ reset: false });
			// After a form the focus goes to the top of the page: it stays on the switch.
			if (held) formElement.querySelector('button')?.focus({ preventScroll: true });
		};
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<h1 class="text-2xl font-bold tracking-tight">{m.admin_nav_products()}</h1>
	{#if owner}
		<div class="flex flex-wrap gap-2">
			<Button variant="secondary" href={resolve('/admin/products/import')}>
				{m.admin_import()}
			</Button>
			<Button href={resolve('/admin/products/new')}>{m.admin_product_new()}</Button>
		</div>
	{/if}
</div>

<form
	role="search"
	method="GET"
	action={resolve('/admin/products')}
	class="mt-4 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
>
	<div>
		<label for="q" class="label">{m.admin_product_search()}</label>
		<input
			id="q"
			type="search"
			name="q"
			maxlength="100"
			autocomplete="off"
			bind:value={text}
			oninput={typed}
			class="field"
		/>
	</div>
	<div>
		<label for="category" class="label">{m.admin_product_category()}</label>
		<select
			id="category"
			name="category"
			class="field"
			value={category ?? ''}
			onchange={(event) => show({ category: event.currentTarget.value })}
		>
			<option value="">{m.admin_product_all_categories()}</option>
			{#each categories as choice (choice.id)}
				<option value={choice.id}>{choice.name}</option>
			{/each}
		</select>
	</div>
	<div>
		<label for="status" class="label">{m.admin_product_status()}</label>
		<select
			id="status"
			name="status"
			class="field"
			value={status ?? ''}
			onchange={(event) => show({ status: event.currentTarget.value })}
		>
			<option value="">{m.admin_product_all_statuses()}</option>
			{#each statuses as choice (choice)}
				<option value={choice}>{statusName[choice]()}</option>
			{/each}
		</select>
	</div>
	<Button type="submit" variant="secondary">{m.admin_product_show()}</Button>
</form>

{#if failed}
	<p class="error" role="alert">{m.admin_product_stock_failed()}</p>
{/if}

{#if products.length}
	<ul class="mt-4 grid gap-2 md:grid-cols-2 lg:grid-cols-1">
		{#each products as product (product.id)}
			<li
				class="card grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 p-3 lg:grid-cols-[3.5rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)_7rem_8rem] lg:items-center"
			>
				{#if product.image}
					<img
						src={smallPicture(product.image)}
						alt=""
						class="size-14 rounded-control bg-tile object-contain"
					/>
				{:else}
					<span class="grid size-14 place-items-center rounded-control bg-tile text-muted">
						<Icon name="box" class="size-6" />
					</span>
				{/if}
				<span class="min-w-0 wrap-anywhere">
					{#if owner}
						<a href={resolve('/admin/products/[id]', { id: product.id })} class="link">
							{product.name}
						</a>
					{:else}
						<span class="font-semibold">{product.name}</span>
					{/if}
					<span class="block text-sm text-muted">{product.category}</span>
				</span>
				<span class="col-start-2 font-semibold tabular-nums lg:col-start-auto">
					{product.priceOre === null ? m.admin_product_no_price() : amount(product.priceOre)}
				</span>
				<span class="col-start-2 text-sm empty:hidden lg:col-start-auto lg:empty:block">
					{#if product.offer}
						{m.admin_product_offer_range({
							price: amount(product.offer.priceOre),
							from: product.offer.from,
							to: product.offer.to
						})}
					{/if}
				</span>
				<span class="col-start-2 text-sm text-muted lg:col-start-auto">
					{statusName[product.status]()}
				</span>
				<div class="col-start-2 lg:col-start-auto">
					{#if product.inStock !== null}
						<form method="POST" action={stockAction} {@attach enhance(stock)}>
							<input type="hidden" name="product" value={product.id} />
							<input type="hidden" name="inStock" value={String(!product.inStock)} />
							<button
								type="submit"
								role="switch"
								aria-checked={product.inStock}
								aria-label={m.admin_product_in_stock_of({ name: product.name })}
								class="flex min-h-11 items-center gap-2 rounded-control font-semibold"
							>
								<span
									class="flex h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors {product.inStock
										? 'justify-end bg-brand-800'
										: 'justify-start bg-control'}"
									aria-hidden="true"
								>
									<span class="size-5 rounded-full bg-white"></span>
								</span>
								<span class="text-sm">{m.admin_product_in_stock()}</span>
							</button>
						</form>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
{:else}
	<Message icon="search" title={m.admin_product_none()} text={m.admin_product_none_hint()} />
{/if}

{#if pages > 1}
	<nav aria-label={m.admin_pages()} class="mt-4 flex flex-wrap items-center justify-center gap-3">
		{#if page > 1}
			<Button variant="secondary" href={address({ page: page - 1 })}>{m.admin_previous()}</Button>
		{/if}
		<p class="text-muted">{m.admin_page_of({ page, pages })}</p>
		{#if page < pages}
			<Button variant="secondary" href={address({ page: page + 1 })}>{m.admin_next()}</Button>
		{/if}
	</nav>
{/if}
