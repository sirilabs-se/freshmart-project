<script lang="ts">
	// Shared by Dialog and Panel: a native modal <dialog>. Escape closes it (native),
	// a click on the dimmed area outside closes it, and focus returns to where it was.
	import type { Snippet } from 'svelte';
	import { findToasts } from './toast.svelte.ts';

	type Props = {
		open: boolean;
		titleId: string;
		class: string;
		/** Nothing closes it: something is being saved. */
		locked?: boolean;
		children: Snippet;
	};

	let { open = $bindable(), titleId, class: className, locked = false, children }: Props = $props();

	// An open modal dialog makes the rest of the page inert, which hides the toast's live region
	// from screen readers. This copy inside the dialog reads the message out instead.
	const toasts = findToasts();

	let dialog: HTMLDialogElement;
	let returnFocusTo: HTMLElement | null = null;

	$effect(() => {
		if (open && !dialog.open) {
			returnFocusTo = document.activeElement as HTMLElement | null;
			dialog.showModal();
			// A toast already showing would now be under the backdrop: bring it back on top.
			toasts?.raise();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	function closed() {
		open = false;
		// This runs a moment after the dialog has closed: what has taken the focus since keeps it.
		// The dialog itself may be gone by then.
		const now = document.activeElement;
		if (!now || now === document.body || dialog?.contains(now)) returnFocusTo?.focus();
		returnFocusTo = null;
	}

	function isOutside(event: MouseEvent | PointerEvent): boolean {
		if (event.target !== dialog) return false;
		const box = dialog.getBoundingClientRect();
		return (
			event.clientX < box.left ||
			event.clientX > box.right ||
			event.clientY < box.top ||
			event.clientY > box.bottom
		);
	}

	// Close only when the press started outside too, so that selecting text in a field and
	// letting go outside the dialog does not close it.
	let pressedOutside = false;

	function pressed(event: PointerEvent) {
		pressedOutside = isOutside(event);
	}

	function clickedOutside(event: MouseEvent) {
		if (!locked && pressedOutside && isOutside(event)) dialog.close();
		pressedOutside = false;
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
		closedby={locked ? 'none' : undefined}
		oncancel={(event) => locked && event.preventDefault()}
		onclose={closed}
		onpointerdown={pressed}
		onclick={clickedOutside}
	>
		{@render children()}
		{#if toasts}
			<!-- A new element for each message, so the same text twice is read out twice. -->
			<p role="status" class="sr-only">
				{#key toasts.current?.id}<span>{toasts.current?.text ?? ''}</span>{/key}
			</p>
		{/if}
	</dialog>
</div>
