<script lang="ts">
	import { untrack } from 'svelte';
	import type { Problems, StoreValues } from '#lib/domain/store-settings.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import EditorForm from './EditorForm.svelte';
	import SettingsPage from './SettingsPage.svelte';
	import { problemText } from './settings-problems.ts';
	import TextArea from './TextArea.svelte';

	type Failed = {
		values: StoreValues;
		key: string;
		version: number;
		changed?: boolean;
		problems: Problems<StoreValues>;
	};

	type Props = {
		values: StoreValues;
		version: number;
		key: string;
		failed: Failed | null;
		saved: boolean;
	};

	let { values: stored, version, key, failed, saved }: Props = $props();

	const original = untrack(() => JSON.stringify(stored));
	let values = $state(untrack(() => ({ ...(failed?.values ?? stored) })));
	const dirty = $derived(!!failed || JSON.stringify(values) !== original);
	const lacking = $derived(!values.legalName.trim() || !values.orgNumber.trim());

	const fieldName: Record<keyof StoreValues, () => string> = {
		legalName: m.admin_settings_legal_name,
		orgNumber: m.admin_settings_org_number,
		contactEmail: m.admin_settings_email,
		contactPhone: m.admin_settings_phone,
		contactAddress: m.admin_settings_address,
		openingHours: m.opening_hours,
		facebookUrl: () => 'Facebook',
		instagramUrl: () => 'Instagram',
		xUrl: () => 'X',
		defaultLocale: m.admin_settings_language,
		orderPrefix: m.admin_settings_prefix
	};
	const errorOf = (field: keyof StoreValues) => problemText(failed?.problems[field]);
	const faults = $derived(
		(Object.keys(failed?.problems ?? {}) as (keyof StoreValues)[]).map((field) => ({
			field,
			text: `${fieldName[field]()}: ${errorOf(field)}`
		}))
	);
	const inputs = ['legalName', 'orgNumber', 'contactEmail', 'contactPhone'] as const;
	const links = ['facebookUrl', 'instagramUrl', 'xUrl'] as const;
</script>

<SettingsPage
	title={m.admin_settings_store()}
	saved={saved && !failed}
	changed={!!failed?.changed}
	reload="/admin/settings/store"
	{faults}
>
	<EditorForm {dirty}>
		{#snippet children(busy)}
			<input type="hidden" name="key" value={failed?.key ?? key} />
			<input type="hidden" name="version" value={failed?.version ?? version} />
			<div class="card grid gap-4 p-4">
				{#each inputs as field (field)}
					<Field
						label={fieldName[field]()}
						name={field}
						autocomplete="off"
						error={errorOf(field)}
						bind:value={values[field]}
					/>
				{/each}
				<p role="status" class="font-semibold">
					{#if lacking}{m.admin_settings_lacking()}{/if}
				</p>
				<TextArea
					label={m.admin_settings_address()}
					name="contactAddress"
					error={errorOf('contactAddress')}
					bind:value={values.contactAddress}
				/>
				<Field
					label={m.opening_hours()}
					name="openingHours"
					autocomplete="off"
					error={errorOf('openingHours')}
					bind:value={values.openingHours}
				/>
				{#each links as field (field)}
					<Field
						label={fieldName[field]()}
						name={field}
						type="url"
						autocomplete="off"
						error={errorOf(field)}
						bind:value={values[field]}
					/>
				{/each}
			</div>
			<div class="card grid gap-4 p-4">
				<div>
					<label for="defaultLocale" class="label">{m.admin_settings_language()}</label>
					<select
						id="defaultLocale"
						name="defaultLocale"
						class="field"
						bind:value={values.defaultLocale}
					>
						<option value="sv">{m.language_sv()}</option>
						<option value="en">{m.language_en()}</option>
					</select>
				</div>
				<Field
					label={m.admin_settings_prefix()}
					name="orderPrefix"
					autocomplete="off"
					autocapitalize="characters"
					hint={m.admin_settings_prefix_hint()}
					error={errorOf('orderPrefix')}
					bind:value={values.orderPrefix}
				/>
			</div>
			<div><Button type="submit" disabled={busy}>{m.admin_product_save()}</Button></div>
		{/snippet}
	</EditorForm>
</SettingsPage>
