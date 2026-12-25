<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { SvelteMap, SvelteSet, SvelteURLSearchParams } from 'svelte/reactivity';
	import { applyAction, enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatPostcode } from '#lib/domain/account.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { canLower, type CancelReason, type OrderStatus } from '#lib/domain/order.ts';
	import { lineTotal } from '#lib/domain/totals.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import CancelOrder from './CancelOrder.svelte';
	import { conflictText } from './conflict.ts';
	import CorrectPayment from './CorrectPayment.svelte';
	import PaymentSheet from './PaymentSheet.svelte';
	import QuantityQuestion from './QuantityQuestion.svelte';
	import type { Review } from './review.ts';
	import SaveQuantities from './SaveQuantities.svelte';
	import { statusLooks } from './status.ts';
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
		promoCode: string | null;
		promoPercent: number | null;
		subtotalOre: number;
		discountOre: number;
		deliveryFeeOre: number;
		totalOre: number;
		cashOre: number;
		paymentMethod: 'cash' | 'card' | null;
		collectedOre: number | null;
		paidAt: Date | null;
		cancelReason: CancelReason | null;
		orderedTotalOre: number | null;
		items: {
			productId: string;
			name: string;
			sizeText: string;
			unitPriceOre: number;
			quantity: number;
			quantityOrdered: number;
			lineTotalOre: number;
		}[];
		events: {
			id: string;
			type: string;
			actorName: string | null;
			createdAt: Date;
			changes: { productId: string; from: number; to: number }[] | null;
			correction: {
				from: { method: 'cash' | 'card' };
				to: { method: 'cash' | 'card' };
				comment: string;
			} | null;
		}[];
		lastEventId: string | null;
	};

	type Form = {
		done?: string;
		problem?: string;
		by?: string | null;
		reasonMissing?: boolean;
		/** The fields as they were sent, after a form that saved nothing. */
		quantities?: Record<string, number>;
		review?: Review & { quantities: Record<string, number> };
		commentProblem?: string;
		comment?: string;
	} | null;

	type Props = {
		order: Order;
		now: Date;
		owner: boolean;
		asked: boolean;
		correcting: boolean;
		form: Form;
	};

	let { order, now, owner, asked, correcting, form }: Props = $props();
	let sheet = $state<{ ask: (order: Order) => void }>();

	const toasts = getToasts();
	let mounted = $state(false);
	onMount(() => (mounted = true));
	/** A help while packing. Not saved. */
	const picked = new SvelteSet<string>();
	/** Lowered quantities that are not saved yet, by product. */
	const draft = new SvelteMap<string, number>();
	let saving = $state(false);
	let offline = $state(false);
	let heading: HTMLHeadingElement;
	let alerts: HTMLDivElement;
	let packingTitle: HTMLHeadingElement;
	let cancelOrder = $state<{ askWith: (reason: CancelReason) => void }>();
	let quantities = $state<{ ask: () => unknown; focus: () => void }>();

	const amount = (ore: number) => formatAmount(ore, getLocale());
	/** Someone else acted, or the step is not to be had: the page is old. */
	const conflict = $derived(form?.problem === 'changed' || form?.problem === 'not-allowed');
	const editable = $derived(canLower(order.status));
	const changed = $derived(
		editable
			? order.items.filter((item) => (draft.get(item.productId) ?? item.quantity) < item.quantity)
			: []
	);
	const nothingLeft = $derived(
		order.items.every((item) => (draft.get(item.productId) ?? item.quantity) === 0)
	);
	const refusal = $derived(
		{
			invalid: m.admin_quantities_invalid,
			unchanged: m.admin_quantities_unchanged,
			unsaved: m.admin_save_first,
			'nothing-left': m.admin_nothing_left_text
		}[form?.problem ?? '']
	);

	const fieldName = (productId: string) => `quantity:${productId}`;
	/** The quantity as the page has it: with what is lowered and not saved. */
	const wanted = (item: Order['items'][number]) =>
		(editable ? draft.get(item.productId) : undefined) ?? item.quantity;
	/** Without JavaScript a field keeps what was sent, even if it was refused. */
	const typed = (item: Order['items'][number]) =>
		form?.quantities?.[item.productId] ?? item.quantity;

	function fields() {
		return new SvelteURLSearchParams([
			['seen', order.lastEventId ?? ''],
			...order.items.map((item) => [fieldName(item.productId), String(wanted(item))])
		]);
	}

	function lower(item: Order['items'][number]) {
		const now = wanted(item);
		if (now > 0) draft.set(item.productId, now - 1);
	}

	async function undo() {
		draft.clear();
		await tick();
		packingTitle.focus();
		packingTitle.scrollIntoView({ block: 'nearest' });
	}
	const next = $derived(
		order.status === 'placed'
			? { to: 'packed', label: m.admin_mark_packed() }
			: order.status === 'packed'
				? { to: 'out_for_delivery', label: m.admin_send_out() }
				: null
	);
	const canCancel = $derived(['placed', 'packed', 'out_for_delivery'].includes(order.status));
	const self = $derived(resolve('/admin/orders/[number]', { number: order.number }));
	/** The list as the person left it, with its tab, search and page. */
	let cameFrom = $state<string>();
	afterNavigate(({ from }) => {
		const path = resolve('/admin/orders');
		if (from?.url.pathname === path) cameFrom = path + from.url.search;
	});
	/** Else the tab of the order's status. */
	const list = $derived(
		cameFrom ??
			`${resolve('/admin/orders')}${order.status === 'placed' ? '' : `?tab=${order.status}`}`
	);
	const ended = $derived(order.events.findLast((event) => event.type === order.status));
	const collector = $derived(order.events.findLast((event) => event.type === 'delivered'));
	const staffName = (name: string) => name || m.role_staff();

	function changesText(changes: NonNullable<Order['events'][number]['changes']>) {
		return changes
			.map(({ productId, from, to }) => {
				const name = order.items.find((item) => item.productId === productId)?.name ?? '';
				return to ? m.admin_change_reduced({ name, from, to }) : m.admin_change_missing({ name });
			})
			.join(', ');
	}

	function deliver(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		sheet?.ask(order);
	}

	function eventText(event: Order['events'][number]) {
		if (event.correction) {
			const { from, to, comment } = event.correction;
			return m.admin_event_corrected({
				from: m[`admin_method_${from.method}`](),
				to: m[`admin_method_${to.method}`](),
				comment
			});
		}
		if (event.changes) return m.admin_event_quantities({ changes: changesText(event.changes) });
		if (event.type === 'cancelled') {
			// Only staff give a reason.
			return event.actorName !== null && order.cancelReason
				? m.admin_event_cancelled_reason({ reason: m[`admin_reason_${order.cancelReason}`]() })
				: m.admin_event_cancelled();
		}
		const texts: Record<string, () => string> = {
			placed: m.admin_event_placed,
			packed: m.admin_event_packed,
			out_for_delivery: m.admin_event_out_for_delivery,
			delivered: m.admin_event_delivered
		};
		return texts[event.type]?.() ?? event.type;
	}

	/** The button that had the focus may be gone: then the heading gets it. */
	async function keepFocus() {
		await tick();
		// Neither is there when the answer led to another page, such as signing in.
		if (!document.activeElement || document.activeElement === document.body) heading?.focus();
		alerts?.querySelector<HTMLElement>('a, button')?.focus();
	}

	async function answered() {
		await tick();
		if (form?.done === 'cancelled') {
			draft.clear();
			toasts.show(m.admin_cancelled_toast({ number: order.number }));
		}
		await keepFocus();
	}

	async function saved() {
		draft.clear();
		toasts.show(m.admin_quantities_saved());
		await keepFocus();
	}

	/** The slip shows what is saved: with changes waiting it would be wrong. */
	function print(event: MouseEvent) {
		if (!changed.length) return;
		event.preventDefault();
		saveFirst();
	}

	function saveFirst() {
		toasts.show(m.admin_save_first(), 'problem');
		quantities?.focus();
	}

	const send: SubmitFunction = ({ cancel, action }) => {
		// Enter in the form asks about the quantities, as the bar's button does.
		if (action.search === '?/review') {
			cancel();
			if (changed.length) quantities?.ask();
			return;
		}
		if (changed.length) {
			cancel();
			saveFirst();
			return;
		}
		if (saving) return cancel();
		saving = true;
		offline = false;
		return async ({ result, update }) => {
			saving = false;
			if (result.type === 'error' && result.status !== 403) {
				offline = true;
			} else if (result.type === 'success') {
				await update({ reset: false });
				const number = order.number;
				toasts.show(
					result.data?.done === 'packed'
						? m.admin_packed_toast({ number })
						: m.admin_sent_toast({ number })
				);
			} else await applyAction(result);
			await keepFocus();
		};
	};

	/** The second click of a double click, or a key held down, must not take the next step. */
	function once(event: MouseEvent) {
		if (event.detail > 1) event.preventDefault();
	}
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() -->
<a href={list} class="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-800">
	<Icon name="back" class="size-5" />{m.admin_nav_orders().replaceAll('\u00ad', '')}
</a>

{#if form?.review}
	<!-- Without JavaScript the question has a page of its own. -->
	<form method="POST" action="?/quantities" class="card mt-4 max-w-xl p-4 sm:p-6">
		<h1 class="mb-3 text-xl font-bold">{m.admin_confirm_title()}</h1>
		<input type="hidden" name="seen" value={order.lastEventId ?? ''} />
		{#each Object.entries(form.review.quantities) as [productId, quantity] (productId)}
			<input type="hidden" name={fieldName(productId)} value={quantity} />
		{/each}
		<QuantityQuestion review={form.review} />
		<div class="mt-6 flex flex-wrap gap-3">
			<Button type="submit">{m.admin_save_quantities()}</Button>
			<Button variant="secondary" href={self} data-sveltekit-reload>
				{m.admin_keep_editing()}
			</Button>
		</div>
	</form>
{/if}

<div bind:this={alerts} role="alert">
	{#if conflict}
		<div
			class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-danger bg-white p-4"
		>
			<p class="flex items-start gap-3 font-semibold wrap-anywhere text-danger">
				<Icon name="alert" class="size-5 shrink-0" />
				{conflictText(form?.problem ?? '', form?.by ?? null)}
			</p>
			<!-- A whole new page, with or without JavaScript. -->
			<Button variant="secondary" href={self} data-sveltekit-reload>{m.admin_reload()}</Button>
		</div>
	{:else if refusal}
		<p
			class="mt-4 flex items-start gap-3 rounded-control border border-danger bg-white p-4 font-semibold text-danger"
		>
			<Icon name="alert" class="size-5 shrink-0" />{refusal()}
		</p>
	{:else if offline}
		<div
			class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-danger bg-white p-4"
		>
			<p class="flex items-start gap-3 font-semibold text-danger">
				<Icon name="alert" class="size-5 shrink-0" />{m.admin_save_failed()}
			</p>
			<Button variant="secondary" onclick={() => (offline = false)}>{m.close()}</Button>
		</div>
	{/if}
</div>

<!-- Nothing can be changed until the person reloads after someone else's change. -->
<div inert={conflict} class={{ hidden: form?.review }}>
	{#if editable}
		<!-- The fields and buttons that belong to it name it, so that the ticks do not. -->
		<form id="quantities" method="POST" action="?/review" {@attach enhance(send)}>
			<input type="hidden" name="seen" value={order.lastEventId ?? ''} />
			<!-- The button that Enter presses, so that it never takes a step. -->
			<button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">
				{m.admin_save_quantities()}
			</button>
		</form>
	{/if}
	<div class="mt-2 flex flex-wrap items-end justify-between gap-4">
		<div class="min-w-0">
			<h1 bind:this={heading} tabindex="-1" class="text-2xl font-bold tracking-tight wrap-anywhere">
				{m.order_title({ number: order.number })}
			</h1>
			<p class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
				<span
					class="inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold {statusLooks[
						order.status
					].look}"
				>
					<Icon name={statusLooks[order.status].icon} class="size-4 shrink-0" />
					{statusLooks[order.status].text()}
				</span>
				<span>{m.order_placed_at({ time: when(order.placedAt, now) })}</span>
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			{#if next}
				<button
					type="submit"
					form="quantities"
					formaction="?/move"
					name="to"
					value={next.to}
					class="btn btn-primary grow sm:grow-0"
					aria-disabled={saving}
					onclick={once}
					onkeydown={(event) => event.repeat && event.preventDefault()}
				>
					{saving ? m.admin_saving() : next.label}
				</button>
			{:else if order.status === 'out_for_delivery'}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- made with resolve() -->
				<a
					href="{self}/deliver"
					class="btn btn-primary grow sm:grow-0"
					aria-haspopup={mounted ? 'dialog' : undefined}
					onclick={deliver}
				>
					{m.admin_deliver_and_pay()}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
			<Button variant="secondary" href="{self}/slip" onclick={print}>
				<Icon name="print" class="size-5" />{m.admin_print_slip()}
			</Button>
			{#if canCancel}
				<CancelOrder
					bind:this={cancelOrder}
					suggested={form?.problem === 'nothing-left' ? 'out_of_stock' : undefined}
					number={order.number}
					seen={order.lastEventId}
					askHref="{self}?cancel"
					keepHref={self}
					{asked}
					reasonMissing={!!form?.reasonMissing}
					done={answered}
				/>
			{/if}
		</div>
	</div>

	{#if (order.status === 'cancelled' || order.status === 'delivered') && ended}
		<p class="mt-4 flex items-center gap-2 rounded-control border border-line bg-white p-4">
			<Icon name={statusLooks[order.status].icon} class="size-5 shrink-0 text-muted" />
			<span class="min-w-0 wrap-anywhere">
				{#if order.status === 'delivered'}
					{m.admin_delivered_at({ when: when(ended.createdAt, now) })}
				{:else if order.cancelReason}
					{m.admin_cancelled_because({
						when: when(ended.createdAt, now),
						reason: m[`admin_reason_${order.cancelReason}`]()
					})}
				{:else}
					{m.admin_cancelled_by_customer({ when: when(ended.createdAt, now) })}
				{/if}
			</span>
		</p>
	{/if}

	<div class="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
		<section class="card min-w-0 self-start p-4 sm:p-6" aria-labelledby="packing-title">
			<div class="flex flex-wrap items-baseline justify-between gap-2">
				<h2 bind:this={packingTitle} id="packing-title" tabindex="-1" class="text-lg font-bold">
					{m.admin_packing_list()}
				</h2>
				{#if mounted}
					<p class="text-sm font-semibold text-muted" aria-live="polite">
						{m.admin_picked_count({ picked: picked.size, total: order.items.length })}
					</p>
				{/if}
			</div>
			<p class="mt-1 text-sm text-muted">
				{editable
					? m.admin_packing_hint()
					: order.status === 'cancelled'
						? m.admin_packing_hint_cancelled()
						: m.admin_packing_hint_out()}
			</p>
			<ul class="mt-3">
				{#each order.items as item (item.productId)}
					{const now = $derived(wanted(item))}
					<li
						class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3 has-[[type=checkbox]:checked]:bg-brand-50 sm:flex-nowrap"
					>
						<label class="flex min-h-11 min-w-0 grow basis-full items-center gap-3 sm:basis-auto">
							<input
								type="checkbox"
								class="size-6 shrink-0"
								checked={picked.has(item.productId)}
								onchange={(event) =>
									event.currentTarget.checked
										? picked.add(item.productId)
										: picked.delete(item.productId)}
							/>
							<span class="min-w-0">
								<span class="block font-medium wrap-anywhere">{item.name}</span>
								<span class="block text-sm text-muted">
									{item.sizeText} · {amount(item.unitPriceOre)}
								</span>
								{#if now === 0}
									<span
										class="mt-1 inline-flex items-center gap-1 rounded-full border border-danger px-2 py-0.5 text-sm font-semibold text-danger"
									>
										<Icon name="alert" class="size-4" />{m.admin_missing()}
									</span>
								{:else if now < item.quantityOrdered}
									<span
										class="mt-1 inline-flex items-center gap-1 rounded-full bg-offer-100 px-2 py-0.5 text-sm font-semibold text-offer-800"
									>
										<Icon name="minus" class="size-4" />
										{m.admin_reduced_from({ count: item.quantityOrdered })}
									</span>
								{/if}
							</span>
						</label>
						<div class="ml-9 flex grow items-center justify-between gap-4 sm:ml-0 sm:grow-0">
							{#if !editable}
								<span class="w-32 text-center font-semibold tabular-nums">
									{m.admin_quantity({ count: now })}
								</span>
							{:else if mounted}
								<div
									role="group"
									aria-label={m.admin_quantity_of({ name: item.name })}
									class="stepper w-32 shrink-0"
								>
									<button
										type="button"
										aria-label={m.admin_one_less({ name: item.name })}
										aria-disabled={now === 0}
										class={{ 'cursor-not-allowed opacity-40': now === 0 }}
										onclick={() => lower(item)}
									>
										<Icon name="minus" class="size-5" />
									</button>
									<span class="grow pr-11 text-center font-semibold tabular-nums">{now}</span>
								</div>
								<input
									type="hidden"
									form="quantities"
									name={fieldName(item.productId)}
									value={now}
								/>
							{:else}
								<input
									type="number"
									form="quantities"
									name={fieldName(item.productId)}
									value={typed(item)}
									min="0"
									max={item.quantity}
									step="1"
									inputmode="numeric"
									aria-label={m.admin_quantity_of({ name: item.name })}
									class="field w-32 shrink-0 text-center"
								/>
							{/if}
							<span class="w-24 text-right font-semibold tabular-nums">
								{amount(lineTotal({ unitPriceOre: item.unitPriceOre, quantity: now }))}
							</span>
						</div>
					</li>
				{/each}
			</ul>
			{#if editable && !mounted}
				<Button type="submit" form="quantities" variant="secondary" class="mt-2">
					{m.admin_save_quantities()}
				</Button>
			{/if}
			<SaveQuantities
				bind:this={quantities}
				count={changed.length}
				{nothingLeft}
				{fields}
				onundo={undo}
				oncancelorder={() => cancelOrder?.askWith('out_of_stock')}
				onsaved={saved}
				ontry={() => (offline = false)}
				onrefused={keepFocus}
			/>
		</section>

		<div class="grid min-w-0 content-start gap-6">
			<section class="card p-4 sm:p-6" aria-labelledby="customer-title">
				<h2 id="customer-title" class="text-lg font-bold">{m.admin_customer()}</h2>
				<p class="mt-2 font-semibold wrap-anywhere">{order.name}</p>
				{#if order.phone}
					<a href="tel:{order.phone}" class="link mt-1 inline-flex min-h-11 items-center gap-2">
						<Icon name="phone" class="size-5" />{order.phone}
					</a>
				{/if}
				<h3 class="mt-3 text-sm font-semibold text-muted">{m.admin_address()}</h3>
				<address class="mt-1 wrap-anywhere not-italic">
					{order.street}<br />{formatPostcode(order.postcode)}
					{order.city}
				</address>
				{#if order.details}
					<p class="mt-2 rounded-control bg-tile px-3 py-2 font-semibold wrap-anywhere">
						<span class="block text-sm font-normal text-muted">{m.admin_door_code()}</span>
						{order.details}
					</p>
				{/if}
				{#if order.note}
					<h3 class="mt-4 flex items-center gap-2 text-sm font-semibold text-muted">
						<Icon name="note" class="size-4" />{m.admin_note()}
					</h3>
					<p
						class="mt-1 rounded-control border border-offer-400 bg-offer-100 p-3 wrap-anywhere whitespace-pre-line"
					>
						{order.note}
					</p>
				{/if}
			</section>

			<section class="card p-4 sm:p-6" aria-labelledby="totals-title">
				<h2 id="totals-title" class="text-lg font-bold">{m.admin_totals()}</h2>
				<dl class="mt-3 grid gap-2">
					<div class="flex justify-between gap-4">
						<dt>{m.admin_subtotal()}</dt>
						<dd class="tabular-nums">{amount(order.subtotalOre)}</dd>
					</div>
					{#if order.discountOre}
						<div class="flex justify-between gap-4">
							<dt class="min-w-0 wrap-anywhere">
								{m.admin_discount({
									code: order.promoCode ?? '',
									percent: order.promoPercent ?? 0
								})}
							</dt>
							<dd class="whitespace-nowrap tabular-nums">− {amount(order.discountOre)}</dd>
						</div>
					{/if}
					<div class="flex justify-between gap-4">
						<dt>{m.admin_delivery()}</dt>
						<dd class="tabular-nums">
							{order.deliveryFeeOre ? amount(order.deliveryFeeOre) : m.admin_free()}
						</dd>
					</div>
					<div class="flex justify-between gap-4 border-t border-line pt-2 text-lg font-bold">
						<dt>{m.admin_total()}</dt>
						<dd class="tabular-nums">{amount(order.totalOre)}</dd>
					</div>
					{#if order.orderedTotalOre !== null}
						<div class="flex justify-between gap-4 text-sm text-muted">
							<dt>{m.admin_total_when_ordered()}</dt>
							<dd class="tabular-nums">{amount(order.orderedTotalOre)}</dd>
						</div>
					{/if}
				</dl>
				{#if order.paymentMethod && order.collectedOre !== null}
					<div class="mt-4 rounded-control bg-brand-50 p-3">
						<p class="font-semibold">
							{m[`admin_paid_${order.paymentMethod}`]({ amount: amount(order.collectedOre) })}
						</p>
						{#if collector && order.paidAt}
							<p class="text-sm wrap-anywhere text-muted">
								{m.admin_collected_by({
									name: staffName(collector.actorName ?? ''),
									when: when(order.paidAt, now)
								})}
							</p>
						{/if}
						{#if owner && order.status === 'delivered'}
							<CorrectPayment
								method={order.paymentMethod}
								collectedOre={order.collectedOre}
								totalOre={order.totalOre}
								cashOre={order.cashOre}
								seen={order.lastEventId}
								askHref="{self}?correct"
								keepHref={self}
								asked={correcting}
								refused={{ commentProblem: form?.commentProblem, comment: form?.comment }}
								done={keepFocus}
							/>
						{/if}
					</div>
				{:else if order.status !== 'cancelled'}
					<div class="mt-4 rounded-control bg-tile p-3">
						<p class="text-sm font-semibold text-muted">{m.admin_to_pay()}</p>
						<p class="mt-1 tabular-nums">{m.admin_pay_card({ amount: amount(order.totalOre) })}</p>
						<p class="tabular-nums">{m.admin_pay_cash({ amount: amount(order.cashOre) })}</p>
					</div>
				{/if}
			</section>

			<section class="card p-4 sm:p-6" aria-labelledby="history-title">
				<h2 id="history-title" class="text-lg font-bold">{m.admin_history()}</h2>
				<ol class="mt-3 grid gap-3">
					{#each order.events.toReversed() as event (event.id)}
						<li class="grid gap-0.5 border-l-2 border-line pl-3">
							<time class="text-sm text-muted" datetime={event.createdAt.toISOString()}>
								{when(event.createdAt, now)}
							</time>
							<span class="wrap-anywhere">
								<span class="font-semibold">
									{event.actorName === null ? order.name : staffName(event.actorName)}
								</span>
								{#if event.actorName === null}
									<span class="text-sm text-muted">({m.admin_customer_word()})</span>
								{/if}
								{eventText(event)}
							</span>
						</li>
					{/each}
				</ol>
			</section>
		</div>
	</div>
</div>

<PaymentSheet bind:this={sheet} done={keepFocus} />
