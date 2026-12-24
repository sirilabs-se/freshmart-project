<script lang="ts">
	import { page } from '$app/state';
	import '#lib/ui/theme.css';
	import favicon from '#lib/assets/favicon.svg';
	import Toast from '#lib/ui/Toast.svelte';
	import { setToasts } from '#lib/ui/toast.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	setToasts();
</script>

<!-- A store's pages have their own icon, set by the shop layout. -->
<svelte:head>
	{#if !page.data.shop}
		<link rel="icon" href={favicon} />
	{/if}
</svelte:head>

{@render children()}

<Toast />
