<!-- The orders that are out, grouped by postcode, made for a phone in one hand. -->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { formatPostcode } from '#lib/domain/account.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { mapLink } from '#lib/domain/map-link.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Message from './Message.svelte';
	import PaymentSheet from './PaymentSheet.svelte';

	type Order = {
		number: string;
		name: string;
		phone: string | null;
		street: string;
		details: string | null;
		postcode: string;
		city: string;
		note: string | null;
		totalOre: number;
		cashOre: number;
		lastEventId: string | null;
	};

	let { orders }: { orders: Order[] } = $props();

	let mounted = $state(false);
	onMount(() => (mounted = true));
	let heading: HTMLHeadingElement;
	let sheet = $state<{ ask: (order: Order) => void }>();

	const title = $derived(m.admin_nav_deliveries().replaceAll('\u00ad', ''));
	// They come sorted by postcode.
	const groups = $derived(
		[...new Set(orders.map((order) => order.postcode))].map((postcode) => ({
			postcode,
			orders: orders.filter((order) => order.postcode === postcode)
		}))
	);
	const count = (number: number) =>
		number === 1 ? m.admin_orders_one() : m.admin_orders_many({ count: number });

	function deliver(event: MouseEvent, order: Order) {
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		sheet?.ask(order);
	}

	// The card is gone, so the heading gets the focus.
	async function done() {
		await tick();
		heading.focus();
	}
</script>

<svelte:head>
	<title>{title} | {m.admin()}</title>
</svelte:head>

<div class="mx-auto max-w-xl">
	<h1 bind:this={heading} tabindex="-1" class="text-2xl font-bold tracking-tight">{title}</h1>
	<p class="mt-1 text-muted">
		{orders.length === 1 ? m.admin_out_one() : m.admin_out_many({ count: orders.length })}
	</p>
	{#each groups as group (group.postcode)}
		<section class="mt-6" aria-labelledby="group-{group.postcode}">
			<h2
				id="group-{group.postcode}"
				class="flex flex-wrap items-baseline justify-between gap-3 text-lg font-bold"
			>
				{m.admin_postcode_group({ postcode: formatPostcode(group.postcode) })}
				<span class="text-sm font-semibold text-muted">{count(group.orders.length)}</span>
			</h2>
			<ul class="mt-2 grid gap-3">
				{#each group.orders as order (order.number)}
					<li class="card min-w-0 p-4">
						<div class="flex flex-wrap items-baseline justify-between gap-3">
							<a
								href={resolve('/admin/orders/[number]', { number: order.number })}
								class="link inline-flex min-h-11 items-center"
							>
								{order.number}
							</a>
							<span class="text-lg font-bold tabular-nums">
								{formatAmount(order.totalOre, getLocale())}
							</span>
						</div>
						<p class="mt-2 text-lg font-semibold wrap-anywhere">{order.name}</p>
						<address class="mt-1 text-lg wrap-anywhere not-italic">
							{order.street}<br />{formatPostcode(order.postcode)}
							{order.city}
						</address>
						{#if order.details}
							<p class="mt-2 rounded-control bg-tile px-3 py-2 text-lg font-semibold wrap-anywhere">
								<span class="block text-sm font-normal text-muted">{m.admin_door_code()}</span>
								{order.details}
							</p>
						{/if}
						{#if order.note}
							<p
								class="mt-2 flex items-start gap-2 rounded-control border border-offer-400 bg-offer-100 p-3"
							>
								<span class="sr-only">{m.admin_note()}:</span>
								<Icon name="note" class="mt-0.5 size-5 shrink-0" />
								<span class="min-w-0 wrap-anywhere whitespace-pre-line">{order.note}</span>
							</p>
						{/if}
						<div class="mt-4 grid grid-cols-2 gap-3">
							<!-- eslint-disable svelte/no-navigation-without-resolve -- another site -->
							<a
								href={mapLink(order)}
								target="_blank"
								rel="noopener noreferrer"
								referrerpolicy="no-referrer"
								class="btn btn-secondary min-h-14 text-lg"
							>
								<Icon name="map" class="size-6 shrink-0" />{m.admin_map()}
								<span class="sr-only">: {order.street} ({m.admin_new_tab()})</span>
							</a>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
							{#if order.phone}
								<a href="tel:{order.phone}" class="btn btn-secondary min-h-14 text-lg">
									<Icon name="phone" class="size-6 shrink-0" />{m.admin_call()}
									<span class="sr-only">: {order.name}</span>
								</a>
							{/if}
						</div>
						<a
							href={resolve('/admin/orders/[number]/deliver', { number: order.number })}
							class="btn btn-primary mt-3 min-h-14 w-full text-lg"
							aria-haspopup={mounted ? 'dialog' : undefined}
							onclick={(event) => deliver(event, order)}
						>
							{m.admin_deliver()}<span class="sr-only">: {order.number}</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<div class="mt-6">
			<Message
				icon="truck"
				title={m.admin_nothing_to_deliver()}
				text={m.admin_nothing_to_deliver_text()}
			>
				<Button variant="secondary" href="{resolve('/admin/orders')}?tab=packed" class="mt-4">
					{m.admin_see_packed()}
				</Button>
			</Message>
		</div>
	{/each}
</div>
<PaymentSheet bind:this={sheet} {done} />
