<script lang="ts">
	// Shows the current message at the top right. It sits in the browser's top layer (a popover),
	// so it stays above an open dialog. A separate live region reads the text out.
	import { m } from '#lib/paraglide/messages.js';
	import Icon from './Icon.svelte';
	import { getToasts } from './toast.svelte.ts';

	const toasts = getToasts();
	let popover: HTMLDivElement;
	const problem = $derived(toasts.current?.kind === 'problem');

	$effect(() => {
		void toasts.raised; // also run when a dialog opens over the toast
		if (!toasts.current) {
			if (popover.matches(':popover-open')) popover.hidePopover();
			return;
		}
		// Showing it again puts it on top of any dialog opened since.
		if (popover.matches(':popover-open')) popover.hidePopover();
		popover.showPopover();
		// Just below the page's header, if it has one and it is on the screen.
		const header = document.querySelector('[data-page-header]');
		popover.style.top = `${Math.max(header?.getBoundingClientRect().bottom ?? 4, 4) + 12}px`;
	});

	function close() {
		toasts.dismiss();
		document.getElementById('main')?.focus({ preventScroll: true });
	}
</script>

<!-- A new element for each message, so the same text twice is read out twice. -->
<p role="status" class="sr-only">
	{#key toasts.current?.id}<span>{toasts.current?.text ?? ''}</span>{/key}
</p>

<div
	bind:this={popover}
	popover="manual"
	class="pointer-events-none fixed inset-auto top-4 right-4 m-0 max-w-[calc(100vw-2rem)] overflow-visible bg-transparent p-0"
>
	{#if toasts.current}
		{#key toasts.current.id}
			<div
				class="pointer-events-auto flex animate-slide-in items-center gap-3 rounded-control p-4 text-white shadow-float [&_:focus-visible]:-outline-offset-4 [&_:focus-visible]:outline-white {problem
					? 'bg-danger'
					: 'bg-brand-600'}"
			>
				{#if problem}
					<Icon name="alert" class="size-5 shrink-0" />
				{:else}
					<span
						class="grid size-4 shrink-0 place-items-center rounded-full bg-white text-brand-600"
					>
						<Icon name="check" class="size-3 [stroke-width:4]" />
					</span>
				{/if}
				<span class="wrap-anywhere">{toasts.current.text}</span>
				<button
					type="button"
					class="-my-2.5 -mr-3.5 -ml-1.5 grid size-11 shrink-0 place-items-center rounded-control transition-opacity hover:opacity-80"
					aria-label={m.close_message()}
					onclick={close}
				>
					<Icon name="close" class="size-4 [stroke-width:3]" />
				</button>
			</div>
		{/key}
	{/if}
</div>
