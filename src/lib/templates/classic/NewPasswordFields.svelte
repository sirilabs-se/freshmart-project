<!-- A password that is being chosen, typed twice, and how strong it is. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Field from '#lib/ui/Field.svelte';
	import { fieldError } from './account-form.ts';
	import PasswordRules from './PasswordRules.svelte';

	type Props = { label: string; confirmLabel: string; problems: Problems };

	let { label, confirmLabel, problems }: Props = $props();

	const passwordError = $derived(fieldError(problems, 'password', true));
	const confirmError = $derived(fieldError(problems, 'confirmPassword'));
	/** The first field of the form with a problem. */
	const first = $derived(Object.keys(problems)[0]);

	let password = $state('');
	let interactive = $state(false);
	let box: HTMLDivElement;
	onMount(() => {
		interactive = true;
		// What was typed before the script had loaded.
		password = box.querySelector('input')!.value;
	});
</script>

<div
	bind:this={box}
	data-password
	oninput={(event) => (password = (event.target as HTMLInputElement).value)}
>
	<Field
		{label}
		icon="lock"
		name="password"
		type="password"
		autocomplete="new-password"
		required
		hint={interactive ? undefined : m.password_rules_hint()}
		error={passwordError}
		autofocus={first === 'password'}
	/>
	{#if interactive}<PasswordRules value={password} />{/if}
</div>
<div data-password>
	<Field
		label={confirmLabel}
		icon="lock"
		name="confirmPassword"
		type="password"
		autocomplete="new-password"
		required
		error={confirmError}
		autofocus={first === 'confirmPassword'}
	/>
</div>
