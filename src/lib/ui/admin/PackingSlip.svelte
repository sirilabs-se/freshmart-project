<!-- One A4 page in black and white. A long order continues on the next, under the same heading. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { formatPostcode } from '#lib/domain/account.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import type { OrderStatus } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { when } from './when.ts';

	type Order = {
		number: string;
		status: OrderStatus;
		placedAt: Date;
		name: string;
		phone: string | null;
		street: string;
		details: string | null;
		postcode: string;
		city: string;
		note: string | null;
		totalOre: number;
		cashOre: number;
		paymentMethod: 'cash' | 'card' | null;
		collectedOre: number | null;
		items: { productId: string; name: string; sizeText: string; quantity: number }[];
	};

	let { order, storeName, now }: { order: Order; storeName: string; now: Date } = $props();

	let mounted = $state(false);
	onMount(() => (mounted = true));

	const amount = (ore: number) => formatAmount(ore, getLocale());
	const lines = $derived(order.items.filter((item) => item.quantity > 0));
	const missing = $derived(order.items.filter((item) => item.quantity === 0));
	const pieces = $derived(order.items.reduce((sum, item) => sum + item.quantity, 0));
</script>

<div class="min-h-dvh bg-tile print:min-h-0 print:bg-white">
	<div
		class="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-3 print:hidden"
	>
		<a
			href={resolve('/admin/orders/[number]', { number: order.number })}
			class="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-800"
		>
			<Icon name="back" class="size-5" />{m.order_title({ number: order.number })}
		</a>
		{#if mounted}
			<Button onclick={() => window.print()}>
				<Icon name="print" class="size-5" />{m.admin_print()}
			</Button>
		{/if}
	</div>

	<main
		id="main"
		class="slip mx-auto w-full max-w-[210mm] bg-white p-4 text-[10.5pt] leading-snug text-ink shadow-card sm:p-[12mm] print:m-0 print:max-w-none print:p-0 print:shadow-none"
	>
		<header class="flex flex-wrap items-start justify-between gap-6 border-b-2 border-ink pb-3">
			<div class="min-w-0">
				<p class="text-[13pt] font-bold wrap-anywhere">{storeName}</p>
				<h1 class="text-[11pt]">{m.admin_packing_slip()}</h1>
			</div>
			<div class="text-right">
				<p class="text-[20pt] leading-none font-bold">{order.number}</p>
				<p class="mt-1">{m.order_placed_at({ time: when(order.placedAt, now) })}</p>
			</div>
		</header>

		{#if order.status === 'cancelled'}
			<p class="mt-4 border-4 border-ink p-3 text-center text-[16pt] font-bold uppercase">
				{m.admin_slip_cancelled()}
			</p>
		{/if}

		<section class="mt-4 grid break-inside-avoid gap-4 sm:grid-cols-2 print:grid-cols-2">
			<div class="min-w-0">
				<h2 class="text-[9pt] font-bold uppercase">{m.admin_customer()}</h2>
				<p class="mt-1 text-[12pt] font-bold wrap-anywhere">{order.name}</p>
				{#if order.phone}<p>{order.phone}</p>{/if}
			</div>
			<div class="min-w-0">
				<h2 class="text-[9pt] font-bold uppercase">{m.admin_address()}</h2>
				<p class="mt-1 text-[12pt] wrap-anywhere">
					{order.street}<br />{formatPostcode(order.postcode)}
					{order.city}
				</p>
				{#if order.details}<p class="mt-1 font-bold wrap-anywhere">{order.details}</p>{/if}
			</div>
		</section>

		{#if order.note}
			<section class="mt-4 border-2 border-ink p-3">
				<h2 class="text-[9pt] font-bold uppercase">{m.admin_note()}</h2>
				<p class="mt-1 wrap-anywhere whitespace-pre-line">{order.note}</p>
			</section>
		{/if}

		<table class="mt-5 w-full table-fixed border-collapse">
			<colgroup>
				<col class="w-8" />
				<col class="w-14" />
				<col />
				<col class="w-20" />
			</colgroup>
			<thead>
				<!-- Printed again on every page, in case the pages get separated. -->
				<tr class="hidden print:table-row">
					<th colspan="4" class="pb-1 text-left text-[9pt] font-bold wrap-anywhere">
						{storeName} · {order.number}
					</th>
				</tr>
				<tr class="border-b-2 border-ink text-left text-[9pt] uppercase">
					<th scope="col" class="py-1.5"><span class="sr-only">{m.admin_slip_packed()}</span></th>
					<th scope="col" class="py-1.5">{m.admin_slip_quantity()}</th>
					<th scope="col" class="py-1.5">{m.admin_slip_product()}</th>
					<th scope="col" class="py-1.5">{m.admin_slip_size()}</th>
				</tr>
			</thead>
			<tbody>
				{#each lines as item (item.productId)}
					<tr class="break-inside-avoid border-b border-ink">
						<td class="py-2">
							<span class="inline-block size-5 border-2 border-ink align-middle" aria-hidden="true"
							></span>
						</td>
						<td class="py-2 text-[12pt] font-bold tabular-nums">{item.quantity}</td>
						<td class="py-2 pr-3 wrap-anywhere">{item.name}</td>
						<td class="py-2 wrap-anywhere">{item.sizeText}</td>
					</tr>
				{/each}
				<!-- In the table, so that the heading is above them on a page of their own too. -->
				<tr class="break-inside-avoid">
					<td colspan="4">
						{#if missing.length}
							<p class="mt-3 break-inside-avoid wrap-anywhere">
								<span class="font-bold">{m.admin_missing()}:</span>
								{missing.map((item) => item.name).join(', ')}
							</p>
						{/if}
						<section
							class="mt-6 flex break-inside-avoid flex-wrap items-end justify-between gap-4 border-t-2 border-ink pt-3"
						>
							<p>
								{pieces === 1 ? m.admin_items_one() : m.admin_items_other({ count: pieces })} ·
								{lines.length === 1
									? m.admin_lines_one()
									: m.admin_lines_other({ count: lines.length })}
							</p>
							{#if order.paymentMethod && order.collectedOre !== null}
								<p class="text-[13pt] font-bold">
									{m[`admin_paid_${order.paymentMethod}`]({ amount: amount(order.collectedOre) })}
								</p>
							{:else if order.status !== 'cancelled'}
								<div class="text-right">
									<p class="text-[9pt] font-bold uppercase">{m.admin_to_pay()}</p>
									<p class="text-[13pt] font-bold tabular-nums">
										{m.admin_pay_card({ amount: amount(order.totalOre) })}
									</p>
									<p class="text-[13pt] font-bold tabular-nums">
										{m.admin_pay_cash({ amount: amount(order.cashOre) })}
									</p>
								</div>
							{/if}
						</section>
					</td>
				</tr>
			</tbody>
		</table>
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
