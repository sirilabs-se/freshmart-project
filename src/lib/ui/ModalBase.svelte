<script lang="ts">
	// Shared by Dialog and Panel: a native modal <dialog>. Escape closes it (native),
	// a click on the dimmed area outside closes it, and focus returns to where it was.
	import type { Snippet } from 'svelte';
	import { findToasts } from './toast.svelte.ts';

	type Props = {
		open: boolean;
		titleId: string;
		class: string;
		children: Snippet;
	};

	let { open = $bindable(), titleId, class: className, children }: Props = $props();

	// An open modal dialog makes the rest of the page inert, which hides the toast's live region
	// from screen readers. This copy inside the dialog reads the message out instead.
	const toasts = findToasts();

	let dialog: HTMLDialogElement;
	let returnFocusTo: HTMLElement | null = null;

	$effect(() => {
		if (open && !dialog.open) {
			returnFocusTo = document.activeElement as HTMLElement | null;
			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	function closed() {
		open = false;
		returnFocusTo?.focus();
		returnFocusTo = null;
	}

	function clickedOutside(event: MouseEvent) {
		if (event.target !== dialog) return;
		const box = dialog.getBoundingClientRect();
		const outside =
			event.clientX < box.left ||
			event.clientX > box.right ||
			event.clientY < box.top ||
			event.clientY > box.bottom;
		if (outside) dialog.close();
	}
</script>

<!-- The wrapper keeps the dialog out of its parent's spacing rules (such as space-y-*), which
     would replace its margin: auto and move it off centre. -->
<div class="contents">
	<!-- The click handler only adds closing by pointer; the keyboard closes the dialog with Escape. -->
	<dialog
		bind:this={dialog}
		class={className}
		aria-labelledby={titleId}
		onclose={closed}
		onclick={clickedOutside}
	>
		{@render children()}
		{#if toasts}
			<p role="status" class="sr-only">{toasts.current?.text ?? ''}</p>
		{/if}
	</dialog>
</div>
