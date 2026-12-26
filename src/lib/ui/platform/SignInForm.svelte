<!-- The sign-in of platform admin. It names no store and has no logo. -->
<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';

	type Answer = {
		email?: string;
		problems?: Problems;
		problem?: 'wrong' | 'too-many';
		minutes?: number;
	};

	let { form }: { form: Answer | null } = $props();

	let lost = $state(false);
	let busy = $state(false);

	const emailError = $derived(
		form?.problems?.email && (form.problems.email === 'empty' ? m.email_empty() : m.email_invalid())
	);
	const passwordError = $derived(
		form?.problems?.password &&
			(form.problems.password === 'empty' ? m.password_empty() : m.password_too_long())
	);
	const message = $derived(
		lost
			? m.platform_offline()
			: form?.problem === 'wrong'
				? m.wrong_sign_in()
				: form?.problem === 'too-many'
					? m.too_many({ minutes: form.minutes ?? 1 })
					: undefined
	);

	const send: SubmitFunction = ({ formElement, cancel }) => {
		if (busy) return cancel();
		busy = true;
		lost = false;
		return async ({ result, update }) => {
			busy = false;
			// Nothing was sent: the page stays as it is, with what was typed.
			if (result.type === 'error') lost = true;
			else await update({ reset: false });
			await tick();
			formElement.querySelector<HTMLElement>('[role="alert"], [aria-invalid="true"]')?.focus();
		};
	};
</script>

<svelte:head>
	<title>{m.sign_in()} | {m.platform_title()}</title>
</svelte:head>

<main class="mx-auto grid max-w-md gap-4 px-4 py-10">
	<h1 class="text-2xl font-bold tracking-tight wrap-anywhere">{m.platform_title()}</h1>
	<!-- The action is named, so that the form posts here whatever address it is shown at. -->
	<form
		method="POST"
		action={resolve('/platform/login')}
		novalidate
		class="card grid gap-4 p-5"
		{@attach enhance(send)}
	>
		{#if message}
			<p role="alert" tabindex="-1" class="error">{message}</p>
		{/if}
		<Field
			label={m.email_address()}
			name="email"
			type="email"
			autocomplete="username"
			required
			value={form?.email ?? ''}
			error={emailError}
		/>
		<Field
			label={m.password()}
			name="password"
			type="password"
			autocomplete="current-password"
			required
			error={passwordError}
		/>
		<Button type="submit" class="w-full">{m.sign_in()}</Button>
	</form>
</main>
