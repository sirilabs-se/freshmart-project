<!-- On to the checkout. A line that is not available blocks it; CartSums says why. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';

	let { class: className = '' }: { class?: string } = $props();

	const cart = getCart();
</script>

{#if cart.view.blocked}
	<Button class="w-full {className}" disabled>{m.checkout_go()}</Button>
{:else}
	<Button class="w-full {className}" href={resolve('/(shop)/checkout')}>{m.checkout_go()}</Button>
{/if}
