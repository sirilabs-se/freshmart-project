<!-- The header's cart. With JavaScript it opens the drawer; without, it goes to the cart page. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';
	import Panel from '#lib/ui/Panel.svelte';
	import type { Shop } from '../types.ts';
	import CartLines from './CartLines.svelte';
	import CartSums from './CartSums.svelte';
	import CheckoutButton from './CheckoutButton.svelte';
	import DeliveryProgress from './DeliveryProgress.svelte';
	import EmptyCart from './EmptyCart.svelte';

	let { shop }: { shop: Shop } = $props();

	const cart = getCart();
	const count = $derived(cart.view.count);
	const total = $derived(formatAmount(cart.view.subtotalOre, getLocale()));
	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);

	let interactive = $state(false);
	/** The drawer is filled when first opened, not on every page. It stays while it slides out. */
	let opened = $state(false);
	/** Changes made in the drawer are seen there, so they are only read out. */
	let said = $state('');
	let box = $state<HTMLDivElement>();
	onMount(() => (interactive = true));
	afterNavigate(() => {
		cart.open = false;
		opened = false;
	});

	function open(event: MouseEvent) {
		if (event.metaKey || event.ctrlKey || event.shiftKey) return;
		event.preventDefault();
		said = '';
		opened = true;
		cart.openDrawer();
	}

	// The line is gone: go on from the button that closes the drawer.
	const lost = () => box?.closest('dialog')?.querySelector('button')?.focus();
</script>

<a
	href={resolve('/(shop)/cart')}
	class="btn btn-primary px-4"
	aria-label={count === 1 ? m.cart_button_one({ total }) : m.cart_button({ count, total })}
	aria-haspopup={interactive ? 'dialog' : undefined}
	onclick={open}
>
	<span class="relative">
		<Icon name="cart" class="size-6" />
		{#if count}
			<span
				class="absolute -top-2.5 -right-3 grid h-5 min-w-5 place-items-center rounded-full bg-offer-400 px-1 text-xs font-bold text-ink tabular-nums"
			>
				{count}
			</span>
		{/if}
	</span>
	<span class="hidden whitespace-nowrap tabular-nums sm:inline {count ? 'ml-2' : ''}">
		{total}
	</span>
</a>

<Panel bind:open={cart.open} title={m.cart_title()} side="right">
	<div bind:this={box} class="-m-5">
		<div role="status" class="sr-only">{said}</div>
		{#if !opened}
			<!-- Nothing yet. -->
		{:else if cart.view.lines.length}
			<div class="bg-brand-50 px-5 py-4 empty:hidden"><DeliveryProgress /></div>
			<div class="px-5">
				<CartLines
					{storeLang}
					say={(text: string) => {
						said = text;
					}}
					{lost}
				/>
			</div>
		{:else}
			<EmptyCart {shop} />
		{/if}
	</div>
	{#snippet footer()}
		{#if opened}
			<CartSums />
			{#if cart.view.lines.length}<CheckoutButton class="mt-4" />{/if}
			<a href={resolve('/(shop)/cart')} class="btn btn-secondary mt-3 w-full">{m.cart_view()}</a>
		{/if}
	{/snippet}
</Panel>
