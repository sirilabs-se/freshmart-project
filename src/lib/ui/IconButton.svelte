<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';
	import type { IconName } from './icons.ts';

	type Props = {
		icon: IconName;
		/** What the button does, read out by screen readers. Required, because the button shows no text. */
		label: string;
		class?: string;
	} & Omit<HTMLButtonAttributes, 'class' | 'children' | 'aria-label'>;

	let { icon, label, type = 'button', class: className = '', ...rest }: Props = $props();
</script>

<button {type} class="icon-btn {className}" aria-label={label} {...rest}>
	<Icon name={icon} />
</button>
