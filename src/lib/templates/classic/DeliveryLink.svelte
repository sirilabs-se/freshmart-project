<!-- "Deliver to". Without JavaScript a link to the addresses; with it, it opens the dialog. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from '#lib/ui/Icon.svelte';

	type Props = { street: string | null; open: () => void; class?: string };

	let { street, open, class: className = '' }: Props = $props();

	let interactive = $state(false);
	onMount(() => (interactive = true));

	function clicked(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		open();
	}
</script>

<a
	href={resolve('/(shop)/account/addresses')}
	class="min-h-11 items-center gap-2 rounded-control px-3 text-left text-sm transition-colors {className}"
	aria-haspopup={interactive ? 'dialog' : undefined}
	onclick={clicked}
>
	<Icon name="pin" class="size-5 shrink-0 text-brand-800" />
	<span class="min-w-0">
		{#if street}
			<span class="block text-muted">{m.deliver_to()}</span>
			<!-- Cut off on screen, read out in full. -->
			<span class="block truncate font-semibold">{street}</span>
		{:else}
			<span class="block truncate font-semibold">{m.deliver_add()}</span>
		{/if}
	</span>
</a>
