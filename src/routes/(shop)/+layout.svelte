<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { setDelivery } from '#lib/delivery-state.svelte.ts';
	import { setCart } from '#lib/cart-state.svelte.ts';
	import { storeShades, templateShades } from '#lib/domain/brand-colours.ts';
	import { seedlingFavicon } from '#lib/ui/seedling.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// Later carts are taken over below.
	// svelte-ignore state_referenced_locally
	const cart = setCart(data.cart);
	setDelivery();
	$effect.pre(() => cart.adopt(data.cart));
	// A tab that empties the cart, by ordering, tells the others to read it again.
	onMount(() => {
		const channel = new BroadcastChannel('cart');
		channel.onmessage = () => cart.refresh();
		return () => channel.close();
	});
	// With Back or Forward the browser may show a page, and its cart, as it was before.
	onMount(() => {
		const [entry] = performance.getEntriesByType('navigation');
		if ((entry as PerformanceNavigationTiming | undefined)?.type === 'back_forward') cart.refresh();
	});
	const restored = (event: PageTransitionEvent) => {
		if (event.persisted) cart.refresh();
	};

	// A note about a form belongs to the page the form came back to. The layout stays.
	let moved = $state(false);
	afterNavigate(({ type }) => {
		if (type !== 'enter') moved = true;
	});

	const Layout = $derived(data.template.Layout);
	const shades = $derived(storeShades(data.shop.brandColor, data.shop.accentColor).shades);
	// Only the `#rrggbb` values that storeShades() made reach this text.
	const style = $derived(
		Object.entries(shades)
			.map(([name, value]) => `--color-${name}:${value};`)
			.join('')
	);
	const favicon = $derived(seedlingFavicon(shades['brand-800'] ?? templateShades['brand-800']));
</script>

<svelte:window onpageshow={restored} />

<svelte:head>
	{#if data.icons}
		<link rel="icon" type="image/png" sizes="32x32" href={data.icons.small} />
		<link rel="icon" type="image/png" sizes="192x192" href={data.icons.large} />
		<link rel="apple-touch-icon" href={data.icons.apple} />
	{:else}
		<link rel="icon" href={favicon} />
	{/if}
	<!-- A page with a text of its own, such as a product's, replaces the tagline. -->
	{#if page.data.description ?? data.shop.tagline}
		<meta name="description" content={page.data.description ?? data.shop.tagline} />
	{/if}
	{#if style}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- checked colours only -->
		{@html `<style>:root{${style}}</style>`}
	{/if}
</svelte:head>

<!-- A receipt is printed on its own. -->
{#if page.status === 200 && page.route.id?.endsWith('/receipt')}
	{@render children()}
{:else}
	<Layout shop={data.shop} account={data.account} cartNote={moved ? null : data.cartNote}>
		{@render children()}
	</Layout>
{/if}
