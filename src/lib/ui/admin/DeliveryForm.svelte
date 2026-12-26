<script lang="ts">
	import { untrack } from 'svelte';
	import { testPostcode, type DeliveryValues, type Problems } from '#lib/domain/store-settings.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import EditorForm from './EditorForm.svelte';
	import SettingsPage from './SettingsPage.svelte';
	import { problemText } from './settings-problems.ts';
	import TextArea from './TextArea.svelte';

	type Failed = {
		values: DeliveryValues;
		key?: string;
		version: number;
		changed?: boolean;
		confirm?: boolean;
		problems?: Problems<DeliveryValues>;
		faulty?: string[];
		/** A postcode that was tried without JavaScript. */
		tested?: boolean;
		postcode?: string;
	};

	type Props = {
		values: DeliveryValues;
		version: number;
		key: string;
		failed: Failed | null;
		saved: boolean;
	};

	let { values: stored, version, key, failed, saved }: Props = $props();

	const original = untrack(() => JSON.stringify(stored));
	let values = $state(untrack(() => ({ ...(failed?.values ?? stored) })));
	const dirty = $derived(JSON.stringify(values) !== original);
	let postcode = $state(untrack(() => failed?.postcode ?? ''));
	const answer = $derived(testPostcode(values.postcodes, postcode));

	const fieldName: Record<keyof DeliveryValues, () => string> = {
		fee: m.admin_settings_fee,
		freeFrom: m.admin_settings_free_from,
		deliveryText: m.admin_settings_delivery_text,
		postcodes: m.admin_settings_postcodes
	};
	const errorOf = (field: keyof DeliveryValues) => problemText(failed?.problems?.[field]);
	const faultyText = $derived(
		failed?.faulty?.length
			? m.admin_settings_faulty_lines({ lines: failed.faulty.join(', ') })
			: undefined
	);
	const faults = $derived([
		...(Object.keys(failed?.problems ?? {}) as (keyof DeliveryValues)[]).map((field) => ({
			field,
			text: `${fieldName[field]()}: ${errorOf(field)}`
		})),
		...(faultyText ? [{ field: 'postcodes', text: faultyText }] : [])
	]);
</script>

<SettingsPage
	title={m.admin_settings_delivery()}
	saved={saved && !failed}
	changed={!!failed?.changed}
	reload="/admin/settings/delivery"
	{faults}
>
	<EditorForm {dirty}>
		{#snippet children(busy)}
			<input type="hidden" name="key" value={failed?.key ?? key} />
			<input type="hidden" name="version" value={failed?.version ?? version} />
			<div class="card grid gap-4 p-4">
				<Field
					label={m.admin_settings_fee()}
					name="fee"
					inputmode="decimal"
					autocomplete="off"
					error={errorOf('fee')}
					bind:value={values.fee}
				/>
				<Field
					label={m.admin_settings_free_from()}
					name="freeFrom"
					inputmode="decimal"
					autocomplete="off"
					hint={m.admin_settings_free_from_hint()}
					error={errorOf('freeFrom')}
					bind:value={values.freeFrom}
				/>
				<TextArea
					label={m.admin_settings_delivery_text()}
					name="deliveryText"
					error={errorOf('deliveryText')}
					bind:value={values.deliveryText}
				/>
				<TextArea
					label={m.admin_settings_postcodes()}
					name="postcodes"
					rows={8}
					hint={m.admin_settings_postcodes_hint()}
					error={faultyText ?? errorOf('postcodes')}
					bind:value={values.postcodes}
				/>
			</div>
			<!-- Enter in this field saves nothing: the first submit button of the form is Save. -->
			<div class="card order-last grid justify-items-start gap-3 p-4">
				<Field
					class="w-full max-w-60"
					label={m.admin_settings_test()}
					name="postcode"
					inputmode="numeric"
					autocomplete="off"
					bind:value={postcode}
					onkeydown={(event: KeyboardEvent) => event.key === 'Enter' && event.preventDefault()}
				/>
				<noscript>
					<button type="submit" class="btn btn-secondary" formaction="?/test">
						{m.admin_settings_test_run()}
					</button>
				</noscript>
				<p role="status">
					{#if answer !== null}
						{answer ? m.admin_settings_test_yes() : m.admin_settings_test_no()}
					{:else if postcode.trim()}
						{m.admin_settings_test_digits()}
					{/if}
				</p>
			</div>
			{#if failed?.confirm}
				<div role="alert" class="card grid gap-2 p-4">
					<p>{m.admin_settings_no_postcodes()}</p>
					<label class="flex min-h-11 items-center gap-3">
						<input type="checkbox" name="confirmEmpty" class="size-5 shrink-0" />
						{m.admin_settings_save_anyway()}
					</label>
				</div>
			{/if}
			<div><Button type="submit" disabled={busy}>{m.admin_product_save()}</Button></div>
		{/snippet}
	</EditorForm>
</SettingsPage>
