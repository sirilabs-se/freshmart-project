<!-- The bar of unsaved quantities, and the questions before they are saved. -->
<script lang="ts">
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import QuantityQuestion from './QuantityQuestion.svelte';
	import type { Review } from './review.ts';

	type Props = {
		/** How many products have a change that is not saved. */
		count: number;
		nothingLeft: boolean;
		/** The fields of the form, as they are now. */
		fields: () => URLSearchParams;
		onundo: () => void;
		oncancelorder: () => void;
		onsaved: () => void;
		/** A new try to save: an earlier error is old. */
		ontry: () => void;
		/** The page now says why nothing was saved. */
		onrefused: () => void;
	};

	let { count, nothingLeft, fields, onundo, oncancelorder, onsaved, ontry, onrefused }: Props =
		$props();

	let review = $state<Review>();
	let asking = $state(false);
	let empty = $state(false);
	let saving = $state(false);
	let failed = $state(false);
	/** The question could not be fetched: said in the bar, where the person is. */
	let offline = $state(false);
	let bar = $state<HTMLDivElement>();

	/** Sends the fields by hand, so that without a connection the changes stay. */
	async function post(action: 'review' | 'quantities') {
		const reply = await fetch(`?/${action}`, {
			method: 'POST',
			headers: { 'x-sveltekit-action': 'true', accept: 'application/json' },
			body: fields()
		});
		const result = deserialize(await reply.text());
		if (result.type === 'error' && result.status !== 403) throw new Error('Not saved');
		return result;
	}

	export function focus() {
		bar?.querySelector<HTMLButtonElement>('[data-save]')?.focus();
	}

	export async function ask() {
		if (saving) return;
		offline = false;
		ontry();
		// With nothing left, the order is cancelled instead.
		if (nothingLeft) return void (empty = true);
		saving = true;
		try {
			const result = await post('review');
			if (result.type === 'success') {
				review = result.data?.review as Review;
				failed = false;
				asking = true;
			} else if (result.type === 'error') await invalidateAll();
			else {
				await applyAction(result);
				onrefused();
			}
		} catch {
			offline = true;
		} finally {
			saving = false;
		}
	}

	async function save() {
		if (saving) return;
		saving = true;
		failed = false;
		try {
			const result = await post('quantities');
			asking = false;
			if (result.type === 'success' || result.type === 'error') await invalidateAll();
			if (result.type !== 'error') await applyAction(result);
			if (result.type === 'success') onsaved();
			else if (result.type === 'failure') onrefused();
		} catch {
			failed = true;
		} finally {
			saving = false;
		}
	}

	function undo() {
		offline = false;
		onundo();
	}

	function cancelInstead() {
		empty = false;
		// The next dialog opens once this one has given the focus back.
		setTimeout(oncancelorder);
	}
</script>

{#if count}
	<div
		bind:this={bar}
		class="sticky bottom-20 z-10 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-control bg-white p-3 shadow-float ring-1 ring-line md:bottom-4"
	>
		<p class="font-semibold" role="status">
			{count === 1 ? m.admin_unsaved_one() : m.admin_unsaved_other({ count })}
		</p>
		<div class="flex flex-wrap gap-2">
			<Button variant="secondary" onclick={undo}>{m.admin_undo()}</Button>
			<button type="button" data-save class="btn btn-primary" onclick={ask}>
				{m.admin_save_quantities()}
			</button>
		</div>
		<div role="alert" class="w-full empty:hidden">
			{#if offline}<p class="error">{m.admin_save_failed()}</p>{/if}
		</div>
	</div>
{/if}

<Dialog bind:open={asking} title={m.admin_confirm_title()} locked={saving}>
	{#if review}<QuantityQuestion {review} />{/if}
	<div role="alert">
		{#if failed}<p class="error mt-3">{m.admin_save_failed()}</p>{/if}
	</div>
	<div class="mt-6 flex flex-wrap justify-end gap-3">
		<Button variant="secondary" disabled={saving} onclick={() => (asking = false)}>
			{m.admin_keep_editing()}
		</Button>
		<button type="button" class="btn btn-primary" aria-disabled={saving} onclick={save}>
			{saving ? m.admin_saving() : m.admin_save_quantities()}
		</button>
	</div>
</Dialog>

<Dialog bind:open={empty} title={m.admin_nothing_left_title()}>
	<p>{m.admin_nothing_left_text()}</p>
	<div class="mt-6 flex flex-wrap justify-end gap-3">
		<Button variant="secondary" onclick={() => (empty = false)}>{m.admin_keep_editing()}</Button>
		<button type="button" class="btn bg-danger text-white" onclick={cancelInstead}>
			{m.admin_cancel_order()}
		</button>
	</div>
</Dialog>
