<!-- "Deliver" as a page: the same steps as the payment sheet, for without JavaScript. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { OrderStatus } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { conflictText } from './conflict.ts';
	import FailReasons from './FailReasons.svelte';
	import PaymentChoices from './PaymentChoices.svelte';

	type Order = {
		number: string;
		name: string;
		status: OrderStatus;
		totalOre: number;
		cashOre: number;
		lastEventId: string | null;
	};
	type Form = {
		done?: 'delivered' | 'cancelled';
		problem?: string;
		by?: string | null;
		methodMissing?: boolean;
		reasonMissing?: boolean;
	} | null;

	let { order, form }: { order: Order; form: Form } = $props();

	let method = $state('');
	let reason = $state('');
	const self = $derived(resolve('/admin/orders/[number]', { number: order.number }));
	const out = $derived(order.status === 'out_for_delivery');
	const said = $derived.by(() => {
		if (form?.problem) return conflictText(form.problem, form.by ?? null);
		if (form?.methodMissing) return m.admin_choose_method();
		if (!out && !form?.done) return m.admin_not_out();
		return undefined;
	});
</script>

<svelte:head>
	<title>{m.order_title({ number: order.number })} | {m.admin()}</title>
</svelte:head>

<div class="mx-auto max-w-xl">
	<h1 class="text-2xl font-bold tracking-tight wrap-anywhere">
		{m.order_title({ number: order.number })}
	</h1>
	<p class="mt-1 wrap-anywhere text-muted">{order.name}</p>
	{#if form?.done}
		<p role="status" class="mt-4 rounded-control border border-line bg-white p-4 font-semibold">
			{form.done === 'delivered'
				? m.admin_delivered_done({ number: order.number })
				: m.admin_cancelled_toast({ number: order.number })}
		</p>
	{/if}
	{#if said}
		<p
			role="alert"
			class="mt-4 flex items-start gap-3 rounded-control border border-danger bg-white p-4 font-semibold wrap-anywhere text-danger"
		>
			<Icon name="alert" class="size-5 shrink-0" />{said}
		</p>
	{/if}
	{#if out && !form?.done}
		<form method="POST" action="?/deliver" class="card mt-4 p-4">
			<input type="hidden" name="seen" value={order.lastEventId ?? ''} />
			<PaymentChoices totalOre={order.totalOre} cashOre={order.cashOre} bind:method />
			<Button type="submit" class="mt-3 min-h-14 w-full text-lg">{m.admin_confirm_paid()}</Button>
		</form>
		<form method="POST" action="?/cancel" class="card mt-4 border-danger p-4">
			<h2 class="mb-2 text-lg font-bold">{m.admin_could_not_deliver()}</h2>
			<input type="hidden" name="seen" value={order.lastEventId ?? ''} />
			<FailReasons number={order.number} missing={!!form?.reasonMissing} bind:reason />
			<Button type="submit" variant="secondary" class="mt-4 text-danger">
				{m.admin_cancel_order()}
			</Button>
		</form>
	{/if}
	<div class="mt-4 flex flex-wrap gap-3">
		<Button variant="secondary" href={resolve('/admin/deliveries')}>
			{m.admin_nav_deliveries().replaceAll('\u00ad', '')}
		</Button>
		<Button variant="secondary" href={self}>{m.order_title({ number: order.number })}</Button>
	</div>
</div>
