<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';

	type Props = {
		title: string;
		text: string;
		/** An optional link, shown as a button with `action` as its text. */
		href?: string;
		action?: string;
		/** A drawing above the title. Product drawings come in task 2.2. */
		picture?: Snippet;
	};

	let { title, text, href, action, picture }: Props = $props();
</script>

<div class="grid place-content-center justify-items-center gap-2 p-8 text-center sm:p-12">
	{@render picture?.()}
	<p class="text-lg font-bold wrap-anywhere">{title}</p>
	<p class="max-w-72 text-muted">{text}</p>
	{#if href && action}
		<Button {href} class="mt-4">{action}</Button>
	{/if}
</div>
