<!-- An order behind its private link: the thanks right after ordering, otherwise its steps. All of
it comes from the order's own copies. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { formatPostcode } from '#lib/domain/account.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { formatDateTime } from '#lib/domain/format-date.ts';
	import { finishedSteps } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { CancelResult, Order, Shop } from '../types.ts';
	import AccountNav from './AccountNav.svelte';
	import CancelNotice from './CancelNotice.svelte';
	import CancelOrder from './CancelOrder.svelte';
	import OrderAgain from './OrderAgain.svelte';
	import StatusBadge from './StatusBadge.svelte';
	import StoreContact from './StoreContact.svelte';

	type Props = {
		shop: Shop;
		order: Order;
		placed: boolean;
		/** A page of the account, rather than the order's private link. */
		account?: boolean;
		/** The address asks whether to cancel. */
		asked?: boolean;
		cancelled?: CancelResult | null;
		/** The page of the receipt, which a delivered order has. */
		receiptHref: string;
	};

	let {
		shop,
		order,
		placed,
		account = false,
		asked = false,
		cancelled = null,
		receiptHref
	}: Props = $props();

	/** A cancel made on this page; until then, what the page came with. */
	let result = $derived(cancelled);
	const noted = (answer: CancelResult) => (result = answer);

	const amount = (ore: number) => formatAmount(ore, getLocale());
	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);

	onMount(() => {
		if (!placed) return;
		// The cart is empty now, in every tab.
		const channel = new BroadcastChannel('cart');
		channel.postMessage('ordered');
		channel.close();
	});

	const done = $derived(finishedSteps(order.status));
	/** The last finished step is the current one. */
	const stateOf = (index: number, finished: number) =>
		index < finished - 1 ? 'done' : index === finished - 1 ? 'current' : 'next';

	const steps = $derived([m.step_placed(), m.step_packed(), m.step_out(), m.step_delivered()]);
	const reduced = $derived(order.items.some((item) => item.quantity < item.quantityOrdered));
	const payment = $derived(
		order.status === 'cancelled'
			? m.order_nothing_to_pay()
			: order.paymentStatus !== 'paid'
				? m.order_pay_on_delivery()
				: order.paymentMethod === 'card'
					? m.order_paid_card({ amount: amount(order.collectedOre ?? order.totalOre) })
					: m.order_paid_cash({ amount: amount(order.collectedOre ?? order.totalOre) })
	);
</script>

{#snippet facts()}
	<dl class="grid gap-5 sm:grid-cols-2">
		<div class="min-w-0 wrap-anywhere">
			<dt class="text-sm text-muted">{m.order_address()}</dt>
			<dd class="font-semibold">
				{order.name}<br />{order.street}<br />
				{#if order.details}{order.details}<br />{/if}
				{formatPostcode(order.postcode)}
				{order.city}
			</dd>
		</div>
		{#if order.phone}
			<div>
				<dt class="text-sm text-muted">{m.order_phone()}</dt>
				<dd class="font-semibold">{order.phone}</dd>
			</div>
		{/if}
		{#if order.deliveryText}
			<div class="min-w-0 wrap-anywhere">
				<dt class="text-sm text-muted">{m.order_delivery_text()}</dt>
				<dd class="font-semibold" lang={storeLang}>{order.deliveryText}</dd>
			</div>
		{/if}
		<div>
			<dt class="text-sm text-muted">{m.order_payment()}</dt>
			<dd class="font-semibold">{payment}</dd>
		</div>
		{#if order.note}
			<div class="min-w-0 sm:col-span-2">
				<dt class="text-sm text-muted">{m.order_note()}</dt>
				<dd class="font-semibold wrap-anywhere whitespace-pre-line">{order.note}</dd>
			</div>
		{/if}
	</dl>
{/snippet}

{#snippet products()}
	{#if reduced}
		<p class="mt-2 font-semibold text-danger">{m.order_reduced()}</p>
	{/if}
	<ul class="mt-2 divide-y divide-line">
		{#each order.items as item, index (index)}
			<li class="flex justify-between gap-3 py-3">
				<span class="min-w-0 wrap-anywhere">
					{#if item.quantity < item.quantityOrdered}
						<span class="sr-only">{m.order_was_quantity()}</span>
						<s class="text-muted">{item.quantityOrdered}</s>
						<span class="sr-only">{m.order_now_quantity()}</span>
					{/if}
					{item.quantity} × <span lang={storeLang}>{item.name}</span>
					<span class="block text-sm text-muted">
						{item.sizeText}, {amount(item.unitPriceOre)}
					</span>
				</span>
				<span class="whitespace-nowrap tabular-nums">{amount(item.lineTotalOre)}</span>
			</li>
		{/each}
	</ul>
	<dl class="grid grid-cols-2 gap-y-1.5 border-t border-line pt-4 tabular-nums [&_dd]:text-right">
		<dt class="text-muted">{m.cart_subtotal()}</dt>
		<dd>{amount(order.subtotalOre)}</dd>
		{#if order.discountOre}
			<dt class="text-muted">
				{m.cart_discount()}{order.promoCode ? ` (${order.promoCode})` : ''}
			</dt>
			<dd class="font-semibold text-offer-800">−{amount(order.discountOre)}</dd>
		{/if}
		<dt class="text-muted">{m.cart_delivery()}</dt>
		<dd>{order.deliveryOre ? amount(order.deliveryOre) : m.cart_free()}</dd>
		<dt class="pt-1 text-lg font-bold">{m.cart_total()}</dt>
		<dd class="pt-1 text-lg font-bold">{amount(order.totalOre)}</dd>
		{#each order.vatLines as line (line.percent)}
			<dt class="text-sm text-muted">{m.order_vat_line({ percent: line.percent })}</dt>
			<dd class="text-sm text-muted">{amount(line.vatOre)}</dd>
		{/each}
	</dl>
{/snippet}

{#snippet page()}
	{#if result}<CancelNotice {shop} {result} />{/if}
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<h1 class="text-3xl font-bold tracking-tight wrap-anywhere sm:text-4xl">
			{m.order_title({ number: order.number })}
		</h1>
		<StatusBadge status={order.status} />
		<p class="w-full text-muted">
			{m.order_placed_at({ time: formatDateTime(order.placedAt, getLocale()) })}
		</p>
	</div>
	<section class="card p-5 sm:p-6" aria-labelledby="progress-title">
		<h2 id="progress-title" class="mb-5 text-lg font-bold">{m.order_progress()}</h2>
		{#if done === null}
			<p class="text-muted">{m.order_cancelled_text()}</p>
		{:else}
			<ol class="grid gap-y-3 sm:grid-cols-4 sm:gap-x-3">
				{#each steps as step, index (step)}
					{const state = $derived(stateOf(index, done))}
					<li
						class="flex items-center gap-3 sm:flex-col sm:items-start"
						aria-current={state === 'current' ? 'step' : undefined}
					>
						<span
							class="grid size-8 shrink-0 place-items-center rounded-full {state === 'done'
								? 'bg-brand-800 text-white'
								: state === 'current'
									? 'border-2 border-brand-800 bg-offer-400 text-ink'
									: 'border-2 border-line bg-white text-muted'}"
							aria-hidden="true"
						>
							{#if state === 'done'}
								<Icon name="check" class="size-4" />
							{:else}
								<span class="text-sm font-bold">{index + 1}</span>
							{/if}
						</span>
						<span class={state === 'next' ? 'text-muted' : 'font-semibold'}>
							{step}<span class="sr-only">
								, {state === 'done'
									? m.step_done()
									: state === 'current'
										? m.step_current()
										: m.step_next()}
							</span>
						</span>
					</li>
				{/each}
			</ol>
		{/if}
	</section>
	<div
		class="grid items-start gap-5 {account ? 'xl:grid-cols-[3fr_2fr]' : 'lg:grid-cols-[3fr_2fr]'}"
	>
		<section class="card min-w-0 p-5 sm:p-6" aria-labelledby="items-title">
			<h2 id="items-title" class="text-lg font-bold">{m.order_products()}</h2>
			{@render products()}
		</section>
		<section class="card min-w-0 p-5 sm:p-6" aria-labelledby="facts-title">
			<h2 id="facts-title" class="mb-4 text-lg font-bold">{m.order_facts()}</h2>
			{@render facts()}
		</section>
	</div>
	{#if order.status === 'packed' || order.status === 'out_for_delivery'}
		<div class="card p-5">
			<p>{m.cancel_contact()}</p>
			<StoreContact {shop} />
		</div>
	{/if}
	{#if account || order.status === 'placed' || order.status === 'delivered'}
		<div class="flex flex-wrap items-center gap-3">
			{#if order.status === 'delivered'}
				<Button variant="secondary" href={receiptHref}>{m.receipt_show()}</Button>
			{/if}
			{#if account}
				<OrderAgain number={order.number} label={m.order_again()} />
			{/if}
			{#if order.status === 'placed'}
				<CancelOrder
					number={order.number}
					action="?/cancel"
					askHref="?cancel"
					keepHref="?"
					{asked}
					done={noted}
				/>
			{/if}
		</div>
	{/if}
{/snippet}

{#if placed}
	<div class="shell max-w-3xl! pt-10 lg:pt-14">
		<div class="animate-enter text-center">
			<span
				class="mx-auto grid size-16 place-items-center rounded-full bg-brand-800 text-white"
				aria-hidden="true"
			>
				<Icon name="check" class="size-8" />
			</span>
			<h1 class="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">{m.order_thanks()}</h1>
			<p class="mt-3 text-muted">{m.order_thanks_number({ number: order.number })}</p>
			<p class="text-muted">{m.order_thanks_email()}</p>
		</div>
		<section class="card mt-8 p-5 sm:p-8" aria-labelledby="details-title">
			<h2 id="details-title" class="mb-4 text-lg font-bold">{m.order_your_delivery()}</h2>
			{@render facts()}
			<h2 class="mt-6 border-t border-line pt-6 text-lg font-bold">{m.order_products()}</h2>
			{@render products()}
		</section>
		<div class="mt-6 flex flex-wrap justify-center gap-3">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- this page without its query -->
			<a href="?" class="btn btn-primary">{m.order_follow()}</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
			<Button variant="secondary" href={resolve('/(shop)')}>{m.order_continue()}</Button>
		</div>
	</div>
{:else if account}
	<AccountNav>
		<div class="space-y-5">{@render page()}</div>
	</AccountNav>
{:else}
	<div class="shell space-y-5 pt-6 lg:pt-8">{@render page()}</div>
{/if}
