<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatPostcode } from '#lib/domain/account.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { orderStatuses, type OrderStatus } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Message from './Message.svelte';
	import { statusLooks } from './status.ts';
	import { when } from './when.ts';

	type Order = {
		number: string;
		placedAt: Date;
		name: string;
		postcode: string;
		totalOre: number;
		hasNote: boolean;
		items: number;
	};

	type Props = {
		tab: OrderStatus;
		search: string;
		page: number;
		pages: number;
		counts: Record<OrderStatus, number>;
		orders: Order[];
		/** The newest order that the list covers: later ones are counted as new. */
		newest: string;
		now: Date;
	};

	let { tab, search, page, pages, counts, orders, newest, now }: Props = $props();

	const checkEvery = 30_000;
	let mounted = $state(false);
	let arrived = $state(0);
	let tabs: HTMLElement;

	/** The address of a view of the list: the tab, the search and the page. */
	function address(to: { tab?: OrderStatus; search?: string; page?: number }) {
		const query = new SvelteURLSearchParams();
		const wanted = { tab, search, page: 1, ...to };
		if (wanted.tab !== 'placed') query.set('tab', wanted.tab);
		if (wanted.search) query.set('q', wanted.search);
		if (wanted.page > 1) query.set('page', String(wanted.page));
		const text = query.toString();
		return `${resolve('/admin/orders')}${text ? `?${text}` : ''}`;
	}

	const orderHref = (number: string) => resolve('/admin/orders/[number]', { number });
	const amount = (ore: number) => formatAmount(ore, getLocale());
	const itemText = (count: number) =>
		count === 1 ? m.admin_items_one() : m.admin_items_other({ count });
	const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
	/** Today's orders show only the time. */
	const listTime = (moment: Date) => {
		const text = when(moment, now);
		const today = m.admin_today({ time: '' });
		return text.startsWith(today) ? text.slice(today.length) : capital(text);
	};

	// New orders are asked about while the page is seen. Without a connection it tries again later.
	$effect(() => {
		const since = newest;
		arrived = 0;
		let last = Date.now();
		let stopped = false;
		const check = async () => {
			if (stopped || document.hidden || Date.now() - last < checkEvery) return;
			last = Date.now();
			try {
				const reply = await fetch(`${resolve('/admin/orders/arrivals')}?since=${since}`, {
					headers: { accept: 'application/json' },
					redirect: 'manual'
				});
				// Signed out, or no longer staff.
				if (reply.type === 'opaqueredirect' || reply.status === 403) stopped = true;
				else if (reply.ok) {
					const { orders: count } = (await reply.json()) as { orders: number };
					if (!stopped) arrived = count;
				}
			} catch {
				// Silent: the next check tries again.
			}
		};
		const timer = setInterval(() => void check(), 1000);
		return () => {
			stopped = true;
			clearInterval(timer);
		};
	});

	/**
	 * What is in the search field. It is the person's while they type: the answer to an earlier
	 * search must not put its own text back.
	 */
	let text = $state(untrack(() => search));
	let typing: ReturnType<typeof setTimeout>;
	const stopSearch = () => clearTimeout(typing);

	// A search that waits must not take the person back from where they went.
	beforeNavigate(stopSearch);
	onMount(() => {
		mounted = true;
		return stopSearch;
	});
	// A link, Back and Forward change the search; the field follows them.
	afterNavigate(({ type, to }) => {
		if (type === 'link' || type === 'popstate') text = to?.url.searchParams.get('q') ?? '';
	});

	async function showArrived() {
		text = '';
		await goto(resolve('/admin/orders'), { refreshAll: true });
		arrived = 0;
		await tick();
		tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
	}

	// Arrow keys move between the tabs, as in the ARIA tabs pattern.
	async function move(event: KeyboardEvent) {
		const last = orderStatuses.length - 1;
		const at = orderStatuses.indexOf(tab);
		const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: last }[event.key];
		if (next === undefined) return;
		event.preventDefault();
		const to = orderStatuses[Math.min(last, Math.max(0, next))];
		text = search;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve()
		await goto(address({ tab: to }), { reset: false });
		tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
	}

	function typed() {
		stopSearch();
		typing = setTimeout(() => {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve()
			void goto(address({ search: text.trim() }), { reset: false, replace: true });
		}, 300);
	}

	const elsewhere = $derived(orderStatuses.filter((status) => counts[status] > 0));
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<h1 class="text-2xl font-bold tracking-tight">{m.admin_nav_orders().replaceAll('\u00ad', '')}</h1>
	<form role="search" method="GET" action={resolve('/admin/orders')} class="w-full sm:w-96">
		{#if tab !== 'placed'}<input type="hidden" name="tab" value={tab} />{/if}
		<label for="search" class="sr-only">{m.admin_search_label()}</label>
		<div class="relative">
			<span class="pointer-events-none absolute inset-y-0 left-3 grid place-items-center">
				<Icon name="search" class="size-5 text-muted" />
			</span>
			<input
				id="search"
				type="search"
				name="q"
				maxlength="100"
				autocomplete="off"
				bind:value={text}
				oninput={typed}
				placeholder={m.admin_search_placeholder()}
				class="field pl-10"
			/>
		</div>
		<button type="submit" class="sr-only" tabindex="-1">{m.admin_search_button()}</button>
	</form>
</div>

<!-- Links, so that they work without JavaScript. -->
<div
	bind:this={tabs}
	role="tablist"
	aria-label={m.admin_tabs_label()}
	class="-mx-4 mt-4 flex overflow-x-auto border-b border-line px-4 lg:mx-0 lg:px-0"
>
	{#each orderStatuses as status (status)}
		{const selected = $derived(status === tab)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- made with resolve() -->
		<a
			role="tab"
			id="tab-{status}"
			href={address({ tab: status })}
			aria-controls="panel"
			aria-selected={selected}
			tabindex={mounted && !selected ? -1 : undefined}
			onkeydown={(event) => void move(event)}
			data-sveltekit-reset="false"
			class="flex min-h-12 shrink-0 items-center gap-2 border-b-[3px] px-3 font-semibold whitespace-nowrap transition-colors {selected
				? 'border-brand-800 text-brand-800'
				: 'border-transparent text-muted hover:text-ink'}"
		>
			{statusLooks[status].text()}
			<span
				class="min-w-7 rounded-full px-2 py-0.5 text-center text-sm tabular-nums {selected
					? 'bg-brand-800 text-white'
					: 'bg-tile text-ink ring-1 ring-line ring-inset'}"
			>
				{counts[status] + (status === 'placed' && !search ? arrived : 0)}
			</span>
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/each}
</div>

<div id="panel" role="tabpanel" tabindex="0" aria-labelledby="tab-{tab}" class="mt-4 rounded-card">
	{#if orders.length}
		<table class="card hidden w-full border-separate border-spacing-0 overflow-hidden lg:table">
			<thead class="bg-tile text-left text-sm text-muted">
				<tr>
					<th scope="col" class="px-4 py-3 font-semibold">{m.admin_col_order()}</th>
					<th scope="col" class="px-4 py-3 font-semibold">{m.admin_col_time()}</th>
					<th scope="col" class="px-4 py-3 font-semibold">{m.admin_col_name()}</th>
					<th scope="col" class="px-4 py-3 font-semibold">{m.admin_col_postcode()}</th>
					<th scope="col" class="px-4 py-3 text-right font-semibold">{m.admin_col_items()}</th>
					<th scope="col" class="px-4 py-3 text-right font-semibold">{m.admin_col_total()}</th>
					<th scope="col" class="px-4 py-3"><span class="sr-only">{m.admin_col_note()}</span></th>
				</tr>
			</thead>
			<tbody>
				{#each orders as order (order.number)}
					<tr
						class="relative transition-colors hover:bg-brand-50 [&>td]:border-t [&>td]:border-line"
					>
						<td class="px-4 py-3">
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() -->
							<a href={orderHref(order.number)} class="link after:absolute after:inset-0">
								{order.number}
							</a>
						</td>
						<td class="px-4 py-3 whitespace-nowrap">{listTime(order.placedAt)}</td>
						<td class="max-w-64 px-4 py-3 wrap-anywhere">{order.name}</td>
						<td class="px-4 py-3 whitespace-nowrap">{formatPostcode(order.postcode)}</td>
						<td class="px-4 py-3 text-right tabular-nums">{order.items}</td>
						<td class="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">
							{amount(order.totalOre)}
						</td>
						<td class="w-12 px-4 py-3">
							{#if order.hasNote}
								<span class="text-brand-800" title={m.admin_has_note()}>
									<Icon name="note" class="size-5" />
									<span class="sr-only">{m.admin_has_note()}</span>
								</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<ul class="grid gap-2 md:grid-cols-2 lg:hidden">
			{#each orders as order (order.number)}
				<li class="min-w-0">
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() -->
					<a
						href={orderHref(order.number)}
						class="card block h-full p-4 transition-colors hover:border-brand-800 active:bg-brand-50"
					>
						<span class="flex flex-wrap items-baseline justify-between gap-x-3">
							<span class="font-semibold text-brand-800">{order.number}</span>
							<span class="text-sm text-muted">{listTime(order.placedAt)}</span>
						</span>
						<span class="mt-1 flex items-start justify-between gap-3">
							<span class="min-w-0 font-medium wrap-anywhere">{order.name}</span>
							{#if order.hasNote}
								<span class="text-brand-800">
									<Icon name="note" class="size-5" />
									<span class="sr-only">{m.admin_has_note()}</span>
								</span>
							{/if}
						</span>
						<span
							class="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted"
						>
							<span>{formatPostcode(order.postcode)} · {itemText(order.items)}</span>
							<span class="text-base font-semibold text-ink tabular-nums">
								{amount(order.totalOre)}
							</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else if search}
		<Message
			icon="search"
			title={m.admin_no_results({ query: search })}
			text={elsewhere.length ? m.admin_found_in() : m.admin_no_results_hint()}
		>
			{#if elsewhere.length}
				<div class="mt-2 flex flex-wrap justify-center gap-2">
					{#each elsewhere as status (status)}
						<Button variant="secondary" href={address({ tab: status })}>
							{statusLooks[status].text()} ({counts[status]})
						</Button>
					{/each}
				</div>
			{/if}
		</Message>
	{:else}
		<Message icon="inbox" title={m[`admin_empty_${tab}`]()} text={m.admin_empty_hint()} />
	{/if}
</div>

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

<!-- It floats over the list, so that nothing moves until the person asks for the orders. -->
<div
	class="pointer-events-none fixed inset-x-0 top-20 z-20 flex justify-center px-4 md:left-[6.5rem] lg:left-60"
>
	{#if arrived}
		<Button class="pointer-events-auto animate-enter shadow-float" onclick={showArrived}>
			<Icon name="up" class="size-5" />
			{arrived === 1 ? m.admin_new_orders_one() : m.admin_new_orders_other({ count: arrived })}
		</Button>
	{/if}
</div>
<p class="sr-only" aria-live="polite">
	{#if arrived}
		{arrived === 1 ? m.admin_new_orders_one() : m.admin_new_orders_other({ count: arrived })}
	{/if}
</p>
