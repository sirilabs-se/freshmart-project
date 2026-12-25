<!-- "Correct payment", for owners: in a dialog, and without JavaScript on the page itself. -->
<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { commentProblem, paymentMethods, type PaymentMethod } from '#lib/domain/order.ts';
	import { maxLengths } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import { conflictText } from './conflict.ts';

	type Props = {
		method: PaymentMethod;
		collectedOre: number;
		totalOre: number;
		cashOre: number;
		seen: string | null;
		/** The pages with and without the form, for without JavaScript. */
		askHref: string;
		keepHref: string;
		asked: boolean;
		/** Sent back by the server, to a page without JavaScript. */
		refused: { commentProblem?: string; comment?: string };
		/** Told when the correction is saved. */
		done: () => void;
	};

	let props: Props = $props();

	const toasts = getToasts();
	let mounted = $state(false);
	onMount(() => (mounted = true));
	let open = $state(false);
	let saving = $state(false);
	let failed = $state(false);
	let conflict = $state('');
	let problem = $state<string>();
	let comment = $state(untrack(() => props.refused.comment ?? ''));
	/** The other one of the two. */
	const other = () => paymentMethods.find((each) => each !== props.method)!;
	let chosen = $state<string>(untrack(other));
	let form = $state<HTMLFormElement>();

	const amount = (ore: number) => formatAmount(ore, getLocale());
	const amounts = $derived({ card: props.totalOre, cash: props.cashOre });
	const problemText = (found: string | undefined) =>
		found === 'empty' ? m.admin_comment_required() : found ? m.admin_comment_invalid() : undefined;

	function ask(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		chosen = other();
		comment = '';
		problem = undefined;
		failed = false;
		conflict = '';
		open = true;
	}

	// Sent by hand, so that without a connection the dialog stays with what is in it.
	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (saving || conflict) return;
		failed = false;
		problem = commentProblem(comment);
		if (problem) return form?.querySelector('textarea')?.focus();
		saving = true;
		try {
			const reply = await fetch((event.currentTarget as HTMLFormElement).action, {
				method: 'POST',
				headers: { 'x-sveltekit-action': 'true', accept: 'application/json' },
				body: new URLSearchParams({ method: chosen, comment, seen: props.seen ?? '' })
			});
			const result = deserialize(await reply.text());
			if (result.type === 'success') {
				open = false;
				await invalidateAll();
				toasts.show(m.admin_payment_corrected());
				props.done();
			} else if (result.type === 'failure') {
				const data = result.data as { problem?: string; by?: string | null };
				if (data.problem) conflict = conflictText(data.problem, data.by ?? null);
				else failed = true;
			} else if (result.type === 'redirect') {
				open = false;
				await applyAction(result);
			} else if (result.status === 403) await invalidateAll();
			else failed = true;
		} catch {
			failed = true;
		} finally {
			saving = false;
			await tick();
			if (conflict) form?.querySelector('a')?.focus();
		}
	}
</script>

{#snippet fields(found: string | undefined)}
	<input type="hidden" name="seen" value={props.seen ?? ''} />
	<p class="wrap-anywhere text-muted">
		{m.admin_now_paid({
			payment: m[`admin_paid_${props.method}`]({ amount: amount(props.collectedOre) })
		})}
	</p>
	<fieldset disabled={saving} class="mt-4 min-w-0">
		<legend class="mb-2 font-semibold">{m.admin_new_method()}</legend>
		<div class="grid gap-2">
			{#each paymentMethods as each (each)}
				<label class="choice">
					<input
						type="radio"
						name="method"
						value={each}
						disabled={each === props.method}
						bind:group={chosen}
					/>
					<Icon name={each} class="size-5 shrink-0 text-muted" />
					<span class="min-w-0 wrap-anywhere">
						{m[`admin_pay_${each}`]({ amount: amount(amounts[each]) })}
						{#if each === props.method}
							<span class="text-sm">({m.admin_saved_now()})</span>
						{/if}
					</span>
				</label>
			{/each}
		</div>
	</fieldset>
	<label for="comment" class="label mt-4">{m.admin_comment()}</label>
	<p id="comment-hint" class="mb-1.5 text-sm text-muted">{m.admin_comment_hint()}</p>
	<textarea
		id="comment"
		name="comment"
		rows="3"
		required
		maxlength={maxLengths.note}
		disabled={saving}
		class="field py-2.5"
		aria-invalid={found ? 'true' : undefined}
		aria-describedby="comment-hint{found ? ' comment-error' : ''}"
		bind:value={comment}></textarea>
	{#if found}<p id="comment-error" class="error">{problemText(found)}</p>{/if}
{/snippet}

{#if (props.asked || props.refused.commentProblem) && !mounted}
	<form method="POST" action="?/correct" class="mt-3 rounded-control border border-line p-4">
		<p class="mb-2 font-bold">{m.admin_correct_payment()}</p>
		{@render fields(props.refused.commentProblem)}
		<div class="mt-4 flex flex-wrap gap-3">
			<Button type="submit">{m.admin_save_correction()}</Button>
			<Button variant="secondary" href={props.keepHref}>{m.admin_go_back()}</Button>
		</div>
	</form>
{:else}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller's address -->
	<a
		href={props.askHref}
		class="btn btn-secondary mt-3 w-full"
		aria-haspopup={mounted ? 'dialog' : undefined}
		onclick={ask}
	>
		{m.admin_correct_payment()}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
	<Dialog bind:open title={m.admin_correct_payment()} locked={saving}>
		<form bind:this={form} method="POST" action="?/correct" onsubmit={send} novalidate>
			{@render fields(problem)}
			<div role="alert" class={[(failed || conflict) && 'mt-3']}>
				{#if failed || conflict}
					<p class="font-semibold wrap-anywhere text-danger">
						{conflict || m.admin_save_failed()}
					</p>
				{/if}
			</div>
			<div class="mt-6 flex flex-wrap justify-end gap-3">
				<Button type="button" variant="secondary" disabled={saving} onclick={() => (open = false)}>
					{m.admin_go_back()}
				</Button>
				{#if conflict}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller's address -->
					<a href={props.keepHref} class="btn btn-primary" data-sveltekit-reload>
						{m.admin_reload()}
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{:else}
					<button type="submit" class="btn btn-primary" aria-disabled={saving}>
						{saving ? m.admin_saving() : m.admin_save_correction()}
					</button>
				{/if}
			</div>
		</form>
	</Dialog>
{/if}
