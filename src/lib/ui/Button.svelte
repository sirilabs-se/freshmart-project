<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Props = {
		variant?: 'primary' | 'secondary' | 'soft';
		/** With href the button is a link. */
		href?: string;
		children: Snippet;
		class?: string;
	} & Omit<HTMLButtonAttributes, 'class' | 'children'> &
		Omit<HTMLAnchorAttributes, 'class' | 'children' | 'type'>;

	let {
		variant = 'primary',
		href,
		type = 'button',
		children,
		class: className = '',
		...rest
	}: Props = $props();

	const classes = $derived(`btn btn-${variant} ${className}`.trim());
</script>

{#if href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller passes an href made with resolve() -->
	<a {href} class={classes} {...rest as HTMLAnchorAttributes}>{@render children()}</a>
{:else}
	<button {type} class={classes} {...rest as HTMLButtonAttributes}>{@render children()}</button>
{/if}
