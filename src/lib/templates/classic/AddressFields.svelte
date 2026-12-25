<!-- The fields of an address, in a dialog or on a page of their own. -->
<script lang="ts">
	import { maxLengths, type AddressInput, type Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Field from '#lib/ui/Field.svelte';
	import { fieldError } from './account-form.ts';

	/** `prefix`: for a second form on a page, so that no two fields have the same id. */
	type Props = { values: AddressInput | undefined; problems: Problems; prefix?: string };

	let { values, problems, prefix = '' }: Props = $props();

	/** The first field with a problem. */
	const first = $derived(Object.keys(problems)[0]);
	const fields = $derived([
		{
			name: 'label',
			label: m.address_label(),
			hint: m.address_label_hint(),
			autocomplete: 'off',
			wide: true
		},
		{ name: 'street', label: m.street(), autocomplete: 'address-line1', wide: true },
		{ name: 'details', label: m.address_details(), autocomplete: 'address-line2', wide: true },
		{ name: 'postcode', label: m.postcode(), autocomplete: 'postal-code', wide: false },
		{ name: 'city', label: m.city(), autocomplete: 'address-level2', wide: false }
	] as const);
</script>

<div class="grid gap-4 sm:grid-cols-2">
	{#each fields as field (field.name)}
		<Field
			label={field.label}
			name={field.name}
			id={prefix + field.name}
			class={field.wide ? 'sm:col-span-2' : ''}
			autocomplete={field.autocomplete}
			inputmode={field.name === 'postcode' ? 'numeric' : undefined}
			required={field.name !== 'details'}
			maxlength={maxLengths[field.name]}
			hint={'hint' in field ? field.hint : undefined}
			value={values?.[field.name]}
			error={fieldError(problems, field.name)}
			autofocus={first === field.name}
		/>
	{/each}
</div>
