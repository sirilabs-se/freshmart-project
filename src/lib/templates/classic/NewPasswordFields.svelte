<!-- A password that is being chosen, typed twice, how strong it is and what it still needs. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { passwordRules, passwordStrength, type Problems } from '#lib/domain/account.ts';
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
	// The rules show from the first time the field has the focus, until all are met. Leaving the
	// field does not close them: the page would move under a tap on what is below.
	let visited = $state(false);
	const rulesOpen = $derived(visited && passwordStrength(password) < passwordRules.length);
	onMount(() => {
		interactive = true;
		const input = box.querySelector('input')!;
		// What was typed, and where the focus was put, before the script had loaded.
		password = input.value;
		visited ||= input === document.activeElement;
	});
</script>

<div
	bind:this={box}
	data-password
	oninput={(event) => {
		const input = event.target as HTMLInputElement;
		password = input.value;
		// The form has emptied the field after sending it: the rules wait for the next focus.
		if (!input.value && input !== document.activeElement) visited = false;
	}}
	onfocusin={(event) => (visited ||= (event.target as HTMLElement).matches('input'))}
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
		describedby={interactive ? `password-strength${rulesOpen ? ' password-rules' : ''}` : undefined}
		autofocus={first === 'password'}
	/>
	{#if interactive}<PasswordRules value={password} open={rulesOpen} />{/if}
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
