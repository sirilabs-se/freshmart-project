<script lang="ts">
	import { resolve } from '$app/paths';
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import type { Again, CodeNote, Shop } from '../types.ts';
	import AgainNotice from './AgainNotice.svelte';
	import CartForm from './CartForm.svelte';
	import CartLines from './CartLines.svelte';
	import CartSums from './CartSums.svelte';
	import CheckoutButton from './CheckoutButton.svelte';
	import DeliveryProgress from './DeliveryProgress.svelte';
	import EmptyCart from './EmptyCart.svelte';
	import PromoCode from './PromoCode.svelte';

	type Props = {
		shop: Shop;
		confirmClear: boolean;
		codeNote: CodeNote | null;
		/** What "Order again" added, without JavaScript. */
		again: Again | null;
	};

	let { shop, confirmClear, codeNote, again }: Props = $props();

	const cart = getCart();
	const count = $derived(cart.view.count);
	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);

	let asking = $state(false);
	/** Null once another page has replaced it. */
	let title: HTMLHeadingElement | null = null;
	const lost = () => title?.focus();
	const cancel = 'btn btn-secondary';

	function ask(event: MouseEvent) {
		event.preventDefault();
		asking = true;
	}

	function cleared() {
		asking = false;
		// After the dialog has closed and tried to give the focus back.
		setTimeout(() => {
			if (!cart.view.lines.length) title?.focus();
		});
	}
</script>

{#snippet confirmButton(done?: () => void)}
	<div data-cart-control>
		<CartForm change="clear" {done}>
			<Button type="submit">{m.cart_clear()}</Button>
		</CartForm>
	</div>
{/snippet}

<div class="shell pt-6 lg:pt-8">
	<h1 bind:this={title} tabindex="-1" class="text-3xl font-bold tracking-tight sm:text-4xl">
		{m.cart_title()}
	</h1>
	<p role="status" class="mt-1 text-muted">
		{count === 0 ? '' : count === 1 ? m.cart_count_one() : m.cart_count({ count })}
	</p>
	{#if again}
		<div role="status" class="mt-4"><AgainNotice result={again} /></div>
	{/if}

	{#if confirmClear && cart.view.lines.length}
		<!-- Without JavaScript, asking is a step of its own. -->
		<section class="card mt-6 p-5 sm:p-6" aria-labelledby="clear-title">
			<h2 id="clear-title" class="text-xl font-bold">{m.cart_clear_title()}</h2>
			<p class="mt-2 text-muted">{m.cart_clear_text()}</p>
			<div class="mt-4 flex flex-wrap gap-3">
				{@render confirmButton()}
				<a href={resolve('/(shop)/cart')} class={cancel}>{m.cart_cancel()}</a>
			</div>
		</section>
	{/if}

	{#if cart.view.lines.length}
		<div class="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_24rem] lg:gap-8">
			<section class="card px-4 sm:px-6" aria-label={m.cart_products()}>
				<div class="flex justify-end border-b border-line py-2">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- only a query is added -->
					<a
						href={`${resolve('/(shop)/cart')}?clear`}
						class="flex min-h-11 items-center font-semibold text-danger underline-offset-4 hover:underline"
						onclick={ask}
					>
						{m.cart_clear()}
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</div>
				<CartLines {storeLang} {lost} />
			</section>

			<section class="card overflow-hidden lg:sticky lg:top-36" aria-labelledby="summary-title">
				<div class="bg-brand-100 px-5 py-4 empty:hidden sm:px-6"><DeliveryProgress /></div>
				<div class="p-5 sm:p-6">
					<h2 id="summary-title" class="mb-4 text-xl font-bold">{m.cart_summary()}</h2>
					<CartSums />
					<PromoCode note={codeNote} />
					<CheckoutButton class="mt-5" />
					<p class="mt-4 text-center text-sm text-muted">{m.cart_pay_on_delivery()}</p>
				</div>
			</section>
		</div>
	{:else}
		<div class="card mt-6"><EmptyCart {shop} /></div>
	{/if}
</div>

<Dialog bind:open={asking} title={m.cart_clear_title()}>
	<p class="text-muted">{m.cart_clear_text()}</p>
	<div class="mt-5 flex flex-wrap justify-end gap-3">
		<Button variant="secondary" onclick={() => (asking = false)}>{m.cart_cancel()}</Button>
		{@render confirmButton(cleared)}
	</div>
</Dialog>
