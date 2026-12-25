<!-- The payment sheet: one tap chooses card or cash, "Confirm paid" saves. It is sent by hand,
so that without a connection the sheet stays with the choice in it. "Could not deliver" asks for
a reason in the same sheet. Without JavaScript the page `deliver` does the same. -->
<script lang="ts">
	import { tick } from 'svelte';
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import type { PaymentMethod } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
	import ModalBase from '#lib/ui/ModalBase.svelte';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import { conflictText } from './conflict.ts';
	import FailReasons from './FailReasons.svelte';
	import PaymentChoices from './PaymentChoices.svelte';

	type Order = {
		number: string;
		name: string;
		totalOre: number;
		cashOre: number;
		lastEventId: string | null;
	};

	/** `done`: the order is delivered or cancelled, and the page has been read again. */
	let { done }: { done: () => void } = $props();

	const toasts = getToasts();
	const titleId = $props.id();

	let order = $state.raw<Order>();
	let open = $state(false);
	let step = $state<'pay' | 'fail'>('pay');
	let method = $state('');
	let reason = $state('');
	let saving = $state(false);
	let failed = $state(false);
	let missing = $state(false);
	let conflict = $state('');
	let form = $state<HTMLFormElement>();

	export function ask(wanted: Order) {
		order = wanted;
		step = 'pay';
		method = '';
		reason = '';
		failed = false;
		missing = false;
		conflict = '';
		open = true;
	}

	async function goTo(next: 'pay' | 'fail') {
		step = next;
		failed = false;
		missing = false;
		await tick();
		form?.querySelector<HTMLInputElement>('[type="radio"]')?.focus();
	}

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (saving || !order || conflict) return;
		const paying = step === 'pay';
		missing = !paying && !reason;
		if (missing) return form?.querySelector<HTMLInputElement>('[type="radio"]')?.focus();
		if (paying && !method) return;
		failed = false;
		saving = true;
		const { number, lastEventId } = order;
		const chosen = method as PaymentMethod;
		const paid = chosen === 'cash' ? order.cashOre : order.totalOre;
		try {
			const address = resolve('/admin/orders/[number]/deliver', { number });
			const reply = await fetch(`${address}?/${paying ? 'deliver' : 'cancel'}`, {
				method: 'POST',
				headers: { 'x-sveltekit-action': 'true', accept: 'application/json' },
				body: new URLSearchParams({
					...(paying ? { method: chosen } : { reason }),
					seen: lastEventId ?? ''
				})
			});
			const result = deserialize(await reply.text());
			if (result.type === 'error') {
				if (result.status === 403) await invalidateAll();
				else failed = true;
			} else if (result.type === 'failure') {
				const data = result.data as { problem?: string; by?: string | null };
				if (data.problem) conflict = conflictText(data.problem, data.by ?? null);
				else failed = true;
			} else if (result.type === 'success') {
				open = false;
				await invalidateAll();
				const amount = formatAmount(paid, getLocale());
				toasts.show(
					paying
						? m.admin_delivered_toast({
								number,
								payment: m[`admin_paid_${chosen}`]({ amount })
							})
						: m.admin_cancelled_toast({ number })
				);
				done();
			} else {
				// Signed out meanwhile.
				open = false;
				await applyAction(result);
			}
		} catch {
			failed = true;
		} finally {
			saving = false;
			await tick();
			if (failed || conflict) form?.querySelector<HTMLElement>('[data-next]')?.focus();
		}
	}
</script>

<ModalBase bind:open {titleId} locked={saving} class="sheet">
	{#if order}
		<div class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				<h2 id={titleId} class="text-xl font-bold wrap-anywhere">
					{step === 'pay' ? m.order_title({ number: order.number }) : m.admin_could_not_deliver()}
				</h2>
				{#if step === 'pay'}<p class="wrap-anywhere text-muted">{order.name}</p>{/if}
			</div>
			<IconButton
				icon="close"
				label={m.close()}
				class="-mt-1 shrink-0"
				disabled={saving}
				onclick={() => (open = false)}
			/>
		</div>
		<form bind:this={form} method="POST" onsubmit={send} novalidate aria-busy={saving}>
			<div class="mt-4">
				{#if step === 'pay'}
					<PaymentChoices
						totalOre={order.totalOre}
						cashOre={order.cashOre}
						disabled={saving || !!conflict}
						bind:method
					/>
				{:else}
					<FailReasons number={order.number} {missing} disabled={saving} bind:reason />
				{/if}
			</div>
			<div role="alert" class={[(failed || conflict) && 'mt-3']}>
				{#if failed || conflict}
					<p
						class="flex items-start gap-3 rounded-control border border-danger p-4 font-semibold wrap-anywhere text-danger"
					>
						<Icon name="alert" class="size-5 shrink-0" />{conflict || m.admin_save_failed()}
					</p>
				{/if}
			</div>
			{#if conflict}
				<!-- A whole new page: what the sheet was opened from is old. -->
				<div class="mt-3">
					<a
						href={resolve('/admin/deliveries')}
						data-next
						class="btn btn-primary w-full"
						data-sveltekit-reload
						onclick={(event) => {
							event.preventDefault();
							location.reload();
						}}
					>
						{m.admin_reload()}
					</a>
				</div>
			{:else if step === 'pay'}
				<button
					type="submit"
					data-next
					class="btn btn-primary mt-3 min-h-14 w-full text-lg"
					disabled={!method}
					aria-disabled={saving}
				>
					{saving ? m.admin_saving() : m.admin_confirm_paid()}
				</button>
				<div class="my-4 border-t border-line"></div>
				<Button
					type="button"
					variant="secondary"
					class="min-h-14 w-full text-danger"
					disabled={saving}
					onclick={() => goTo('fail')}
				>
					{m.admin_could_not_deliver()}
				</Button>
			{:else}
				<div class="mt-6 flex flex-wrap justify-end gap-3">
					<Button type="button" variant="secondary" disabled={saving} onclick={() => goTo('pay')}>
						{m.admin_go_back()}
					</Button>
					<button
						type="submit"
						data-next
						class="btn bg-danger text-white hover:opacity-90"
						aria-disabled={saving}
					>
						{saving ? m.admin_saving() : m.admin_cancel_order()}
					</button>
				</div>
			{/if}
		</form>
	{/if}
</ModalBase>
