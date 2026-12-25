<!-- The account's orders, with search and a filter that are in the address. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { formatDateTime } from '#lib/domain/format-date.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import EmptyState from '#lib/ui/EmptyState.svelte';
	import type { CancelResult, OrderListView, Shop } from '../types.ts';
	import AccountNav from './AccountNav.svelte';
	import CancelNotice from './CancelNotice.svelte';
	import CancelOrder from './CancelOrder.svelte';
	import OrderAgain from './OrderAgain.svelte';
	import { statusText } from './order-status.ts';
	import Picture from './Picture.svelte';
	import StoreContact from './StoreContact.svelte';

	type Props = { shop: Shop; view: OrderListView; cancelled: CancelResult | null };

	let { shop, view, cancelled }: Props = $props();

	/** A cancel made on this page; until then, what the page came with. */
	let result = $derived(cancelled);
	const noted = (answer: CancelResult) => (result = answer);
	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);
	const path = resolve('/(shop)/account/orders');

	/** The list's address with its search and filter. */
	function query(page: number, more: Record<string, string> = {}) {
		const search = new URLSearchParams({
			...(view.search && { q: view.search }),
			...(view.filter !== 'all' && { status: view.filter }),
			...(page > 1 && { page: String(page) }),
			...more
		}).toString();
		return search ? `?${search}` : '';
	}
	const action = $derived(`?/cancel&${query(view.page).slice(1)}`);

	const filters = [
		['all', m.orders_filter_all],
		['processing', m.status_processing],
		['out', m.status_out],
		['delivered', m.status_delivered],
		['cancelled', m.status_cancelled]
	] as const;
</script>

<AccountNav>
	<h1 class="text-3xl font-bold tracking-tight">{m.orders()}</h1>

	{#if result}
		<div class="mt-4"><CancelNotice {shop} {result} /></div>
	{/if}

	{#if view.any}
		<form
			method="GET"
			action={path}
			role="search"
			class="mt-5 flex flex-wrap items-end gap-3"
			data-sveltekit-keepfocus
		>
			<label class="min-w-0 grow basis-60">
				<span class="mb-1 block text-sm font-semibold">{m.orders_search()}</span>
				<input type="search" name="q" value={view.search} maxlength="100" class="field w-full" />
			</label>
			<label class="min-w-0 grow basis-40 sm:grow-0">
				<span class="mb-1 block text-sm font-semibold">{m.orders_filter()}</span>
				<select name="status" class="field w-full">
					{#each filters as [value, label] (value)}
						<option {value} selected={view.filter === value}>{label()}</option>
					{/each}
				</select>
			</label>
			<Button type="submit" variant="secondary">{m.orders_search_button()}</Button>
		</form>
	{/if}

	{#if !view.orders.length}
		<div class="card mt-5">
			<EmptyState
				title={view.any ? m.orders_no_match() : m.orders_none()}
				text=""
				href={view.any ? path : resolve('/(shop)')}
				action={view.any ? m.orders_filter_all() : m.order_continue()}
			/>
		</div>
	{:else}
		<ul class="mt-5 space-y-4">
			{#each view.orders as order (order.number)}
				<li class="card min-w-0 p-4 sm:p-6">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="min-w-0">
							<h2 class="text-lg font-bold wrap-anywhere">
								<a
									href={resolve('/(shop)/account/orders/[number]', { number: order.number })}
									class="hover:underline"
								>
									{m.order_title({ number: order.number })}
								</a>
							</h2>
							<p class="text-sm text-muted">
								{m.order_placed_at({ time: formatDateTime(order.placedAt, getLocale()) })}
							</p>
						</div>
						<p class="rounded-full bg-brand-100 px-3 py-1 text-sm font-semibold text-brand-800">
							{statusText(order.status)}
						</p>
					</div>
					<ul class="mt-4 flex flex-wrap gap-2" aria-label={m.order_products()}>
						{#each order.products as product (product.productId)}
							<li class="size-14 rounded-control bg-tile p-1.5">
								<Picture image={product.image} class="size-full" />
								<span class="sr-only" lang={storeLang}>{product.quantity} × {product.name}</span>
							</li>
						{/each}
						{#if order.more}
							<li class="grid size-14 place-items-center rounded-control bg-tile font-semibold">
								<span aria-hidden="true">+{order.more}</span>
								<span class="sr-only">{m.orders_more({ count: order.more })}</span>
							</li>
						{/if}
					</ul>
					<div class="mt-4 flex flex-wrap items-center justify-between gap-4">
						<p class="text-lg font-bold tabular-nums">
							{formatAmount(order.totalOre, getLocale())}
						</p>
						<div class="flex flex-wrap items-center gap-2">
							{#if order.status === 'placed'}
								<CancelOrder
									number={order.number}
									{action}
									askHref="{path}{query(view.page, { cancel: order.number })}"
									keepHref="{path}{query(view.page)}"
									asked={view.asked === order.number}
									done={noted}
								/>
							{/if}
							<Button
								variant="secondary"
								href={resolve('/(shop)/account/orders/[number]', { number: order.number })}
								aria-label={m.orders_view_named({ number: order.number })}
							>
								{m.orders_view()}
							</Button>
							{#if order.status === 'delivered' || order.status === 'cancelled'}
								<OrderAgain
									number={order.number}
									label={m.order_again()}
									name={m.order_again_named({ number: order.number })}
								/>
							{/if}
						</div>
					</div>
					{#if order.status === 'packed' || order.status === 'out_for_delivery'}
						<div class="mt-3 text-sm text-muted">
							<p>{m.cancel_contact()}</p>
							<StoreContact {shop} />
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		{#if view.pages > 1}
			<nav aria-label={m.orders_pages()} class="mt-5 flex flex-wrap items-center gap-3">
				{#if view.page > 1}
					<Button variant="secondary" href="{path}{query(view.page - 1)}">
						{m.orders_previous()}
					</Button>
				{/if}
				<p class="text-muted">{m.orders_page({ page: view.page, pages: view.pages })}</p>
				{#if view.page < view.pages}
					<Button variant="secondary" href="{path}{query(view.page + 1)}">{m.orders_next()}</Button>
				{/if}
			</nav>
		{/if}
	{/if}
</AccountNav>
