<script lang="ts">
	import { onMount } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from './Icon.svelte';
	import type { IconName } from './icons.ts';

	type Props = {
		label: string;
		/** A small drawing before the label. */
		icon?: IconName;
		name: string;
		/** Defaults to the name. */
		id?: string;
		/** Help that is always shown below the field. */
		hint?: string;
		/** A problem with the value, usually sent back by the server. */
		error?: string;
		/** The ids of other texts about the field, separated by spaces. */
		describedby?: string;
		value?: string | number | null;
		class?: string;
	} & Omit<HTMLInputAttributes, 'class' | 'name' | 'id' | 'value' | 'children'>;

	let {
		label,
		icon,
		name,
		id = name,
		hint,
		error,
		describedby,
		type = 'text',
		value = $bindable(),
		class: className = '',
		...rest
	}: Props = $props();

	const isPassword = $derived(type === 'password');
	let passwordShown = $state(false);
	// The show/hide button needs JavaScript, so it appears only once the page runs it.
	let interactive = $state(false);
	onMount(() => {
		interactive = true;
	});

	const hintId = $derived(`${id}-hint`);
	const errorId = $derived(`${id}-error`);
	const describedBy = $derived(
		[hint ? hintId : '', error ? errorId : '', describedby].filter(Boolean).join(' ') || undefined
	);
</script>

<div class={className}>
	<label for={id} class="label {icon ? 'flex items-center gap-2' : ''}">
		{#if icon}<Icon name={icon} class="size-4 shrink-0 text-brand-800" />{/if}{label}
	</label>
	<div class={isPassword ? 'relative' : undefined}>
		<input
			{id}
			{name}
			type={isPassword && passwordShown ? 'text' : type}
			bind:value
			aria-describedby={describedBy}
			aria-invalid={error ? 'true' : undefined}
			class="field {isPassword && interactive ? 'pr-12' : ''}"
			{...rest}
		/>
		{#if isPassword && interactive}
			<button
				type="button"
				class="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-control text-muted transition-colors hover:text-brand-800"
				aria-label={passwordShown ? m.hide_password() : m.show_password()}
				aria-controls={id}
				onclick={() => (passwordShown = !passwordShown)}
			>
				<Icon name={passwordShown ? 'eyeOff' : 'eye'} class="size-5" />
			</button>
		{/if}
	</div>
	{#if hint}
		<p id={hintId} class="mt-1.5 text-sm text-muted">{hint}</p>
	{/if}
	{#if error}
		<p id={errorId} class="error">{error}</p>
	{/if}
</div>
