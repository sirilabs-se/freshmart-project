<script lang="ts">
	import '#lib/ui/theme.css';
	import favicon from '#lib/assets/favicon.svg';
	import Toast from '#lib/ui/Toast.svelte';
	import { setToasts } from '#lib/ui/toast.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	setToasts();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}

<Toast />
