<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type {
		CodeStatus,
		PromoFormProblem,
		PromoProblems,
		PromoValues
	} from '#lib/domain/promo-form.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import ConfirmDelete from './ConfirmDelete.svelte';
	import EditorForm from './EditorForm.svelte';
	import Faults from './Faults.svelte';
	import { inPlace } from './in-place.ts';
	import { promoDates } from './promo-dates.ts';

	type Failed = {
		values?: PromoValues;
		key?: string;
		version?: number | null;
		changed?: boolean;
		used?: boolean;
		confirm?: boolean;
		problems?: PromoProblems;
	};

	type Props = {
		values: PromoValues;
		key: string;
		promo?: {
			id: string;
			version: number;
			status: CodeStatus;
			orders: number;
			cancelled: number;
		};
		failed: Failed | null;
		saved?: boolean;
	};

	let { values: stored, key, promo, failed, saved = false }: Props = $props();

	const original = untrack(() => JSON.stringify(stored));
	let values = $state(untrack(() => ({ ...(failed?.values ?? stored) })));
	const dirty = $derived(!!failed?.values || JSON.stringify(values) !== original);

	// An order took the code while the form was open: the page is read again, to show what can
	// still be done.
	const taken = $derived(!!failed?.used);
	$effect(() => {
		if (taken) void invalidateAll();
	});

	let lost = $state(false);
	// The page is drawn anew after the step, so the button is found again.
	const turn = inPlace(
		(offline) => (lost = offline),
		() => document.getElementById('turn')
	);

	const statusName = {
		works: m.admin_promo_works,
		planned: m.admin_promo_planned,
		expired: m.admin_promo_expired,
		off: m.admin_promo_off
	};
	const usedText = (orders: number, cancelled: number) =>
		cancelled
			? m.admin_promo_orders_cancelled({ count: orders, cancelled })
			: m.admin_promo_orders({ count: orders });

	const problemText: Record<PromoFormProblem, () => string> = {
		code: m.admin_promo_error_code,
		'code-taken': m.admin_promo_error_taken,
		percent: m.admin_promo_error_percent,
		date: m.admin_promo_error_date,
		'date-order': m.admin_product_error_offer_order
	};
	const fieldName = {
		code: m.admin_promo_code,
		percent: m.admin_promo_percent,
		firstDay: m.admin_promo_first_day,
		lastDay: m.admin_promo_last_day
	};
	const errorOf = (field: keyof PromoProblems) => {
		const problem = failed?.problems?.[field];
		return problem && problemText[problem]();
	};
	const faults = $derived(
		(Object.keys(failed?.problems ?? {}) as (keyof PromoProblems)[]).map((field) => ({
			field,
			text: `${fieldName[field]()}: ${errorOf(field)}`
		}))
	);
</script>

<a href={resolve('/admin/promo-codes')} class="link inline-flex min-h-11 items-center">
	{m.admin_nav_promo_codes()}
</a>
<div class="flex flex-wrap items-center gap-3">
	<h1 class="min-w-0 text-2xl font-bold tracking-tight wrap-anywhere">
		{promo ? stored.code : m.admin_promo_new()}
	</h1>
	{#if promo}
		<span class="rounded-full bg-white px-3 py-1 text-sm font-semibold ring-1 ring-line ring-inset">
			{statusName[promo.status]()}
		</span>
	{/if}
</div>

<p role="status" tabindex="-1" data-saved class="mt-2 font-semibold text-brand-800">
	{#if saved && !failed}{m.admin_product_saved()}{/if}
</p>

{#if failed?.used}
	<p role="alert" class="card mt-2 p-4">{m.admin_promo_used()}</p>
{:else if failed?.changed && promo}
	<div role="alert" class="card mt-2 grid justify-items-start gap-2 p-4">
		<p>{m.admin_changed()}</p>
		<a
			href={resolve('/admin/promo-codes/[id]', { id: promo.id })}
			class="link"
			data-sveltekit-reload
		>
			{m.admin_product_load_newest()}
		</a>
	</div>
{:else}
	<Faults {faults} />
{/if}

{#if promo?.orders}
	<div class="card mt-4 grid max-w-3xl justify-items-start gap-2 p-4">
		<p class="font-semibold">{stored.percent} %</p>
		<p>{promoDates(stored.firstDay, stored.lastDay)}</p>
		{#if stored.firstOrderOnly}<p>{m.admin_promo_first_order()}</p>{/if}
		<p>{usedText(promo.orders, promo.cancelled)}</p>
		<p class="text-muted">{m.admin_promo_used()}</p>
		<form method="POST" action={stored.isActive ? '?/off' : '?/on'} {@attach enhance(turn)}>
			<Button type="submit" id="turn">
				{stored.isActive ? m.admin_promo_turn_off() : m.admin_promo_turn_on()}
			</Button>
		</form>
		{#if lost}<p class="error" role="alert">{m.admin_product_offline()}</p>{/if}
	</div>
{:else}
	<EditorForm {dirty}>
		{#snippet children(busy)}
			<input type="hidden" name="key" value={failed?.key ?? key} />
			{#if promo}
				<input type="hidden" name="version" value={failed?.version ?? promo.version} />
			{/if}
			<div class="card grid gap-4 p-4 sm:grid-cols-2">
				<Field
					label={m.admin_promo_code()}
					name="code"
					autocomplete="off"
					autocapitalize="characters"
					class="[&_input]:uppercase"
					spellcheck="false"
					error={errorOf('code')}
					bind:value={values.code}
				/>
				<Field
					label={m.admin_promo_percent()}
					name="percent"
					inputmode="numeric"
					error={errorOf('percent')}
					bind:value={values.percent}
				/>
				<Field
					label={m.admin_promo_first_day()}
					name="firstDay"
					type="date"
					error={errorOf('firstDay')}
					bind:value={values.firstDay}
				/>
				<Field
					label={m.admin_promo_last_day()}
					name="lastDay"
					type="date"
					error={errorOf('lastDay')}
					bind:value={values.lastDay}
				/>
				<label class="flex min-h-11 items-center gap-3">
					<input
						type="checkbox"
						name="firstOrderOnly"
						class="size-5 shrink-0"
						bind:checked={values.firstOrderOnly}
					/>
					{m.admin_promo_first_order()}
				</label>
				<label class="flex min-h-11 items-center gap-3">
					<input
						type="checkbox"
						name="isActive"
						class="size-5 shrink-0"
						bind:checked={values.isActive}
					/>
					{m.admin_promo_active()}
				</label>
			</div>
			<div><Button type="submit" disabled={busy}>{m.admin_product_save()}</Button></div>
			<!-- After Save, so that Enter in a field does not answer the question. -->
			{#if failed?.confirm && values.percent.trim() === '100'}
				<div role="alert" class="card grid justify-items-start gap-3 p-4">
					<p>{m.admin_promo_confirm()}</p>
					<Button type="submit" variant="soft" name="confirmed" value="yes" disabled={busy}>
						{m.admin_promo_confirm_yes()}
					</Button>
				</div>
			{/if}
		{/snippet}
	</EditorForm>
	{#if promo}<ConfirmDelete question={m.admin_promo_delete_ask()} />{/if}
{/if}
