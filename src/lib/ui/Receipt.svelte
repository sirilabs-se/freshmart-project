<!-- The receipt of a delivered order: black and white, on A4 or a phone, without the shop's header
and footer. A long one continues on the next page. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { formatAmount, formatDifference } from '#lib/domain/format-amount.ts';
	import { formatDate } from '#lib/domain/format-date.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';

	type Receipt = {
		number: string;
		deliveredAt: Date;
		correctedAt: Date | null;
		items: {
			name: string;
			sizeText: string;
			quantity: number;
			unitPriceOre: number;
			totalOre: number;
		}[];
		subtotalOre: number;
		discountOre: number;
		promoCode: string | null;
		deliveryOre: number;
		totalOre: number;
		vatLines: { percent: number; amountOre: number; vatOre: number }[];
		method: 'card' | 'cash';
		paidOre: number;
		roundingOre: number;
		seller: {
			legalName: string;
			orgNumber: string | null;
			address: string | null;
			email: string | null;
			phone: string | null;
		};
	};

	/** `back`: the order's page. */
	let { receipt, back }: { receipt: Receipt; back: string } = $props();

	let mounted = $state(false);
	onMount(() => (mounted = true));

	const amount = (ore: number) => formatAmount(ore, getLocale());
	const seller = $derived(receipt.seller);
</script>

<div class="min-h-dvh bg-tile print:min-h-0 print:bg-white">
	<div
		class="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-3 print:hidden"
	>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
		<a href={back} class="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-800">
			<Icon name="back" class="size-5" />{m.order_title({ number: receipt.number })}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{#if mounted}
			<Button onclick={() => window.print()}>
				<Icon name="print" class="size-5" />{m.receipt_print()}
			</Button>
		{/if}
	</div>

	<main
		id="main"
		class="mx-auto w-full max-w-[210mm] bg-white p-4 text-sm leading-snug text-ink shadow-card sm:p-[12mm] print:m-0 print:max-w-none print:p-0 print:text-[10.5pt] print:shadow-none"
	>
		<header class="border-b-2 border-ink pb-3 wrap-anywhere">
			<p class="text-lg font-bold">{seller.legalName}</p>
			{#if seller.orgNumber}<p>{m.email_order_org({ number: seller.orgNumber })}</p>{/if}
			{#if seller.address}<p class="whitespace-pre-line">{seller.address}</p>{/if}
			{#if seller.email}<p>{seller.email}</p>{/if}
			{#if seller.phone}<p>{seller.phone}</p>{/if}
		</header>

		<div class="mt-4 break-inside-avoid">
			<h1 class="text-2xl font-bold">{m.receipt_title()}</h1>
			<p class="mt-1 font-semibold wrap-anywhere">{m.order_title({ number: receipt.number })}</p>
			<p>{m.receipt_delivered({ date: formatDate(receipt.deliveredAt, getLocale()) })}</p>
		</div>

		<!-- On a narrow screen each product is a block of its own, so that nothing is squeezed. -->
		<ul class="mt-4 border-t border-ink sm:hidden print:hidden">
			{#each receipt.items as item, index (index)}
				<li class="border-b border-ink py-2">
					<p class="wrap-anywhere">{item.quantity} × {item.name}, {item.sizeText}</p>
					<p class="flex flex-wrap justify-between gap-x-3 tabular-nums">
						<span>{m.receipt_each({ amount: amount(item.unitPriceOre) })}</span>
						<span class="font-semibold">{amount(item.totalOre)}</span>
					</p>
				</li>
			{/each}
		</ul>
		<table class="mt-4 hidden w-full border-collapse sm:table print:table">
			<thead>
				<tr class="border-b-2 border-ink text-left">
					<th scope="col" class="py-1.5 pr-2">{m.receipt_quantity()}</th>
					<th scope="col" class="w-full py-1.5 pr-2">{m.receipt_product()}</th>
					<th scope="col" class="py-1.5 pr-2">{m.receipt_size()}</th>
					<th scope="col" class="py-1.5 pr-2 text-right whitespace-nowrap">{m.receipt_price()}</th>
					<th scope="col" class="py-1.5 text-right">{m.receipt_sum()}</th>
				</tr>
			</thead>
			<tbody>
				{#each receipt.items as item, index (index)}
					<tr class="break-inside-avoid border-b border-ink align-top">
						<td class="py-1.5 pr-2 tabular-nums">{item.quantity}</td>
						<td class="py-1.5 pr-2 wrap-anywhere">{item.name}</td>
						<td class="py-1.5 pr-2 whitespace-nowrap">{item.sizeText}</td>
						<td class="py-1.5 pr-2 text-right whitespace-nowrap tabular-nums">
							{amount(item.unitPriceOre)}
						</td>
						<td class="py-1.5 text-right whitespace-nowrap tabular-nums">
							{amount(item.totalOre)}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>

		<div class="break-inside-avoid">
			<dl class="mt-3 ml-auto grid max-w-80 grid-cols-2 gap-y-1 tabular-nums [&_dd]:text-right">
				<dt>{m.cart_subtotal()}</dt>
				<dd>{amount(receipt.subtotalOre)}</dd>
				{#if receipt.discountOre}
					<dt class="wrap-anywhere">
						{m.cart_discount()}{receipt.promoCode ? ` (${receipt.promoCode})` : ''}
					</dt>
					<dd>−{amount(receipt.discountOre)}</dd>
				{/if}
				<dt>{m.cart_delivery()}</dt>
				<dd>{amount(receipt.deliveryOre)}</dd>
				<dt class="text-lg font-bold">{m.cart_total()}</dt>
				<dd class="text-lg font-bold">{amount(receipt.totalOre)}</dd>
			</dl>

			<table class="mt-4 w-full border-collapse text-right tabular-nums">
				<thead>
					<tr class="border-b-2 border-ink">
						<th scope="col" class="py-1 text-left">{m.receipt_vat_rate()}</th>
						<th scope="col" class="py-1">{m.receipt_vat_base()}</th>
						<th scope="col" class="py-1">{m.receipt_vat()}</th>
					</tr>
				</thead>
				<tbody>
					{#each receipt.vatLines as line (line.percent)}
						<tr class="border-b border-ink">
							<th scope="row" class="py-1 text-left font-normal">{line.percent}%</th>
							<td class="py-1">{amount(line.amountOre)}</td>
							<td class="py-1">{amount(line.vatOre)}</td>
						</tr>
					{/each}
				</tbody>
			</table>

			<div class="mt-4 text-right">
				{#if receipt.method === 'cash'}
					<p>
						{m.receipt_rounding({ amount: formatDifference(receipt.roundingOre, getLocale()) })}
					</p>
				{/if}
				<p class="text-lg font-bold">
					{m[`order_paid_${receipt.method}`]({ amount: amount(receipt.paidOre) })}
				</p>
				{#if receipt.correctedAt}
					<p>
						{m.receipt_corrected({ date: formatDate(receipt.correctedAt, getLocale()) })}
					</p>
				{/if}
			</div>
		</div>
	</main>
</div>

<style>
	@page {
		size: A4;
		margin: 12mm;

		@bottom-right {
			content: counter(page) ' / ' counter(pages);
			font-size: 9pt;
		}
	}
</style>
