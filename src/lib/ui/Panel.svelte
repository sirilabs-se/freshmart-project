<script lang="ts">
	import type { Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';
	import IconButton from './IconButton.svelte';
	import ModalBase from './ModalBase.svelte';

	type Props = {
		open: boolean;
		title: string;
		/** The side it slides in from. */
		side?: 'left' | 'right';
		children: Snippet;
	};

	let { open = $bindable(false), title, side = 'right', children }: Props = $props();
	const titleId = $props.id();
</script>

<ModalBase bind:open {titleId} class="panel panel-{side}">
	<div class="flex h-full flex-col">
		<div class="flex items-center justify-between gap-4 border-b border-line py-2.5 pr-3 pl-5">
			<h2 id={titleId} class="text-xl font-bold wrap-anywhere">{title}</h2>
			<IconButton icon="close" label={m.close()} onclick={() => (open = false)} />
		</div>
		<div class="grow overflow-y-auto overscroll-contain p-5">{@render children()}</div>
	</div>
</ModalBase>
