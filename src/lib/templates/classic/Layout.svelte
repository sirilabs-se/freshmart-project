<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import type { Account, Shop } from '../types.ts';
	import AuthHeader from './AuthHeader.svelte';
	import Footer from './Footer.svelte';
	import Header from './Header.svelte';

	type Props = { shop: Shop; account: Account | null; children: Snippet };

	let { shop, account, children }: Props = $props();

	// The pages for signing in have a short header and no footer, as in the design.
	const authPage = $derived(page.data.authPage);
</script>

{#if authPage}
	<AuthHeader {shop} {authPage} signedIn={!!account} />
{:else}
	<Header {shop} {account} />
{/if}
<main id="main" tabindex="-1">{@render children()}</main>
{#if !authPage}
	<Footer {shop} />
{/if}
