<script lang="ts">
	import type { Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';
	import IconButton from './IconButton.svelte';
	import ModalBase from './ModalBase.svelte';

	type Props = { open: boolean; title: string; locked?: boolean; children: Snippet };

	let { open = $bindable(false), title, locked = false, children }: Props = $props();
	const titleId = $props.id();
</script>

<ModalBase bind:open {titleId} {locked} class="modal">
	<div class="mb-4 flex items-start justify-between gap-4">
		<h2 id={titleId} class="text-xl font-bold wrap-anywhere">{title}</h2>
		<IconButton
			icon="close"
			label={m.close()}
			class="-mt-1 -mr-2"
			disabled={locked}
			onclick={() => (open = false)}
		/>
	</div>
	{@render children()}
</ModalBase>
