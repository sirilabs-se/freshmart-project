<!-- "Cancel order", which asks first: in a dialog, and without JavaScript on the page itself. -->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { applyAction, enhance, type SubmitFunction } from '$app/forms';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import type { CancelResult } from '../types.ts';

	type Props = {
		number: string;
		/** Where the form goes, and the pages with and without the question. */
		action: string;
		askHref: string;
		keepHref: string;
		/** The address asks for the question. */
		asked: boolean;
		done: (result: CancelResult) => void;
	};

	let { number, action, askHref, keepHref, asked, done }: Props = $props();

	let interactive = $state(false);
	onMount(() => (interactive = true));
	let open = $state(false);
	let sending = $state(false);

	function ask(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		open = true;
	}

	const send: SubmitFunction = ({ cancel }) => {
		if (sending) return cancel();
		sending = true;
		return async ({ result, update }) => {
			sending = false;
			open = false;
			// The dialog closes, and gives the focus back, before the message takes it.
			await tick();
			// No answer: the page stays as it is.
			if (result.type === 'error') done({ number, outcome: 'no-answer' });
			else if (result.type === 'success') {
				const { outcome } = result.data!.cancel as CancelResult;
				await update({ reset: false });
				done({ number, outcome });
			} else await applyAction(result);
		};
	};
</script>

{#snippet confirm()}
	<form method="POST" {action} {@attach enhance(send)}>
		<input type="hidden" name="number" value={number} />
		<Button type="submit" aria-disabled={sending}>{m.cancel_order()}</Button>
	</form>
{/snippet}

{#if asked && !interactive}
	<div class="w-full rounded-control border border-danger p-4" role="group">
		<p class="font-bold">{m.cancel_title()}</p>
		<p class="mt-1 mb-3 wrap-anywhere">{m.cancel_text({ number })}</p>
		<div class="flex flex-wrap gap-3">
			{@render confirm()}
			<Button variant="secondary" href={keepHref}>{m.cancel_keep()}</Button>
		</div>
	</div>
{:else}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller's address -->
	<a
		href={askHref}
		class="btn text-danger hover:underline"
		aria-label={m.cancel_order_named({ number })}
		aria-haspopup={interactive ? 'dialog' : undefined}
		onclick={ask}
	>
		{m.cancel_order()}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
	<Dialog bind:open title={m.cancel_title()}>
		<p class="mb-5 wrap-anywhere">{m.cancel_text({ number })}</p>
		<div class="flex flex-wrap gap-3">
			{@render confirm()}
			<Button variant="secondary" onclick={() => (open = false)}>{m.cancel_keep()}</Button>
		</div>
	</Dialog>
{/if}
