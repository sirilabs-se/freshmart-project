<!-- "Cancel order" asks for a reason: in a dialog, and without JavaScript on the page itself. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { cancelReasons, type CancelReason } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';

	type Props = {
		number: string;
		seen: string | null;
		/** The pages with and without the question, for without JavaScript. */
		askHref: string;
		keepHref: string;
		asked: boolean;
		reasonMissing: boolean;
		/** Without JavaScript: the question, with this reason chosen. */
		suggested?: CancelReason;
		/** Told when the server has answered. */
		done: () => void;
	};

	let { number, seen, askHref, keepHref, asked, reasonMissing, suggested, done }: Props = $props();

	let mounted = $state(false);
	onMount(() => (mounted = true));
	let open = $state(false);
	let saving = $state(false);
	let failed = $state(false);
	let missing = $state(false);
	let chosen = $state<string>(untrack(() => suggested ?? ''));
	let dialogForm = $state<HTMLFormElement>();

	/** Opens the question with a reason already chosen. */
	export function askWith(reason: CancelReason) {
		chosen = reason;
		failed = false;
		missing = false;
		open = true;
	}

	function ask(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		failed = false;
		missing = false;
		open = true;
	}

	// Sent by hand, so that without a connection the dialog stays with the choice in it.
	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		failed = false;
		missing = !chosen;
		if (missing) return dialogForm?.querySelector<HTMLInputElement>('[type="radio"]')?.focus();
		saving = true;
		const form = event.currentTarget as HTMLFormElement;
		try {
			const reply = await fetch(form.action, {
				method: 'POST',
				headers: { 'x-sveltekit-action': 'true', accept: 'application/json' },
				body: new URLSearchParams({ reason: chosen, seen: seen ?? '' })
			});
			const result = deserialize(await reply.text());
			if (result.type === 'error') {
				if (result.status === 403) await invalidateAll();
				else failed = true;
				return;
			}
			open = false;
			if (result.type === 'success') await invalidateAll();
			await applyAction(result);
			done();
		} catch {
			failed = true;
		} finally {
			saving = false;
		}
	}
</script>

{#snippet fields(missingReason: boolean)}
	<input type="hidden" name="seen" value={seen ?? ''} />
	<fieldset
		disabled={saving}
		aria-describedby={missingReason ? 'reason-error' : undefined}
		class="min-w-0"
	>
		<legend class="mb-3 wrap-anywhere text-muted">{m.admin_cancel_text({ number })}</legend>
		<div class="grid gap-2">
			{#each cancelReasons as reason (reason)}
				<label class="choice">
					<input type="radio" name="reason" value={reason} bind:group={chosen} />
					{m[`admin_reason_${reason}`]()}
				</label>
			{/each}
		</div>
	</fieldset>
	{#if missingReason}<p id="reason-error" class="error">{m.admin_choose_reason()}</p>{/if}
{/snippet}

<!-- A form sent without JavaScript that had no reason asks again. -->
{#if (asked || reasonMissing || suggested) && !mounted}
	<form method="POST" action="?/cancel" class="w-full rounded-control border border-danger p-4">
		<p class="mb-2 font-bold">{m.admin_cancel_order()}</p>
		{@render fields(reasonMissing)}
		<div class="mt-4 flex flex-wrap gap-3">
			<Button type="submit">{m.admin_cancel_order()}</Button>
			<Button variant="secondary" href={keepHref}>{m.admin_go_back()}</Button>
		</div>
	</form>
{:else}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller's address -->
	<a
		id="cancel-order"
		href={askHref}
		class="btn btn-secondary text-danger"
		aria-haspopup={mounted ? 'dialog' : undefined}
		onclick={ask}
	>
		{m.admin_cancel_order()}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
	<Dialog bind:open title={m.admin_cancel_order()} locked={saving}>
		<form bind:this={dialogForm} method="POST" action="?/cancel" onsubmit={send} novalidate>
			{@render fields(missing)}
			<div role="alert">
				{#if failed}<p class="error mt-3">{m.admin_save_failed()}</p>{/if}
			</div>
			<div class="mt-6 flex flex-wrap justify-end gap-3">
				<Button variant="secondary" disabled={saving} onclick={() => (open = false)}>
					{m.admin_go_back()}
				</Button>
				<button type="submit" class="btn bg-danger text-white" aria-disabled={saving}>
					{saving ? m.admin_saving() : m.admin_cancel_order()}
				</button>
			</div>
		</form>
	</Dialog>
{/if}
