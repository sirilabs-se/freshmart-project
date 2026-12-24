<!-- "Add", or once the product is in the cart, one less and one more. -->
<script lang="ts">
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import CartForm from './CartForm.svelte';

	type Props = {
		product: { id: string; name: string };
		say?: (text: string) => void;
		/** Where the focus goes when this control is gone. */
		lost?: () => void;
	};

	let { product, say, lost }: Props = $props();

	const cart = getCart();
	const quantity = $derived(cart.quantity(product.id));
	/** Null once another page has replaced it. */
	let box: HTMLDivElement | null = null;
	/** From "Add" to the quantity and back, the focus stays on the button that adds. */
	const keep = () => box?.querySelector<HTMLElement>('[data-cart-add]')?.focus();
</script>

<div bind:this={box} data-cart-control>
	{#if quantity}
		<div class="stepper" role="group" aria-label={m.cart_quantity({ name: product.name })}>
			<CartForm change="less" productId={product.id} {say} lost={lost ?? keep}>
				<button type="submit" aria-label={m.cart_one_less({ name: product.name })}>
					<Icon name="minus" class="size-5" />
				</button>
			</CartForm>
			<span class="min-w-6 text-center font-semibold tabular-nums">{quantity}</span>
			<CartForm change="add" productId={product.id} {say} lost={keep}>
				<button type="submit" data-cart-add aria-label={m.cart_one_more({ name: product.name })}>
					<Icon name="plus" class="size-5" />
				</button>
			</CartForm>
		</div>
	{:else}
		<CartForm change="add" productId={product.id} {say} lost={keep}>
			<Button
				type="submit"
				class="w-full"
				data-cart-add
				aria-label={m.cart_add_product({ name: product.name })}
			>
				<Icon name="plus" class="size-5" />{m.cart_add()}
			</Button>
		</CartForm>
	{/if}
</div>
