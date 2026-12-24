<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Shop } from '../types.ts';
	import Footer from './Footer.svelte';
	import Header from './Header.svelte';

	let { shop, children }: { shop: Shop; children: Snippet } = $props();
</script>

<Header {shop} />
<main id="main" tabindex="-1">{@render children()}</main>
<Footer {shop} />
