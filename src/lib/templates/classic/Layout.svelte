<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import type { Account, CartOutcome, Shop } from '../types.ts';
	import { cartText } from './cart-text.ts';
	import AuthHeader from './AuthHeader.svelte';
	import Footer from './Footer.svelte';
	import Header from './Header.svelte';

	type Props = {
		shop: Shop;
		account: Account | null;
		cartNote: CartOutcome | null;
		children: Snippet;
	};

	let { shop, account, cartNote, children }: Props = $props();

	// The pages for signing in have a short header and no footer, as in the design.
	const authPage = $derived(page.data.authPage);
</script>

{#if authPage}
	<AuthHeader {shop} {authPage} signedIn={!!account} />
{:else}
	<Header {shop} {account} />
{/if}
<main id="main" tabindex="-1">
	{#if cartNote}
		<p role="alert" class="shell pt-4 font-semibold text-danger">{cartText(cartNote)}</p>
	{/if}
	{@render children()}
</main>
{#if !authPage}
	<Footer {shop} />
{/if}
