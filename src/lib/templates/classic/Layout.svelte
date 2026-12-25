<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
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

<!--
	The page is pale in a box of its own. The body, which a phone also shows above the page, takes
	the colour of the top bar (theme.css).
-->
<div class="min-h-dvh bg-page">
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
		<!-- On a phone the short header has no room for it, and these pages have no footer. -->
		{#if authPage && shop.pages.includes('contact')}
			<p class="pb-6 text-center sm:hidden">
				<a
					href={resolve('/(shop)/[page=contentPage]', { page: 'contact' })}
					class="inline-flex min-h-11 items-center px-3 text-sm text-muted transition-colors hover:text-brand-800"
				>
					{m.contact()}
				</a>
			</p>
		{/if}
	</main>
	{#if !authPage}
		<Footer {shop} />
	{/if}
</div>
