<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { newPasswordProblems, textProblem, type Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import type { AccountForm, InviteView, Shop } from '../types.ts';
	import { enhanceAccountForm, fieldError, fieldText, formError } from './account-form.ts';
	import AuthCard from './AuthCard.svelte';
	import FormError from './FormError.svelte';
	import NewPasswordFields from './NewPasswordFields.svelte';

	type Form = AccountForm & { values?: { firstName: string; lastName: string } };
	type Props = { shop: Shop; form: Form | null; page: InviteView };

	let { shop, form, page }: Props = $props();

	let checked = $state<Problems | null>(null);
	let lost = $state(false);
	const problems = $derived(checked ?? form?.problems ?? {});
	const known = untrack(() => (page.view === 'accept' ? page : null));
	let firstName = $state(untrack(() => form?.values?.firstName ?? known?.firstName ?? ''));
	let lastName = $state(untrack(() => form?.values?.lastName ?? known?.lastName ?? ''));

	const title = $derived(
		{
			accept: m.invite_title({ store: shop.name }),
			'bad-link': m.bad_link_title(),
			done: m.invite_done_title()
		}[page.view]
	);
	const intro = $derived(
		page.view === 'accept'
			? page.role === 'owner'
				? m.invite_as_owner({ store: shop.name })
				: m.invite_as_staff({ store: shop.name })
			: page.view === 'done'
				? m.invite_done_intro()
				: m.invite_bad_link()
	);
	const side = $derived({
		heading: m.invite_title({ store: shop.name }),
		text: m.new_password_text(),
		points: [m.rule_length(), m.rule_uppercase(), m.rule_number(), m.rule_special()]
	});

	const send = enhanceAccountForm(
		(data) => {
			const found = Object.entries({
				firstName: textProblem(fieldText(data, 'firstName'), 'firstName'),
				lastName: textProblem(fieldText(data, 'lastName'), 'lastName'),
				...newPasswordProblems({
					password: fieldText(data, 'password'),
					confirmPassword: fieldText(data, 'confirmPassword')
				})
			}).filter(([, problem]) => problem);
			checked = found.length ? Object.fromEntries(found) : null;
			return !checked;
		},
		() => (checked = null),
		(none) => (lost = none)
	);
</script>

<svelte:head>
	<title>{title} | {shop.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<AuthCard {...side} icon="key">
	<div class="text-center">
		<h1 class="text-2xl font-bold tracking-tight wrap-anywhere">{title}</h1>
		<p class="mt-1 text-sm wrap-anywhere text-muted">{intro}</p>
	</div>

	{#if page.view === 'accept'}
		<form
			method="POST"
			action="?token={encodeURIComponent(page.token)}"
			novalidate
			{@attach enhance(send)}
		>
			<FormError message={checked ? undefined : formError(form)} />
			<input type="hidden" name="token" value={page.token} />
			<div class="mt-4 space-y-4">
				<Field
					label={m.first_name()}
					name="firstName"
					autocomplete="given-name"
					required
					error={fieldError(problems, 'firstName')}
					bind:value={firstName}
				/>
				<Field
					label={m.last_name()}
					name="lastName"
					autocomplete="family-name"
					required
					error={fieldError(problems, 'lastName')}
					bind:value={lastName}
				/>
				<NewPasswordFields
					label={m.new_password()}
					confirmLabel={m.confirm_password()}
					{problems}
				/>
				{#if lost}<p role="alert" class="error">{m.invite_no_answer()}</p>{/if}
				<Button type="submit" class="w-full">{m.invite_accept()}</Button>
			</div>
		</form>
	{:else if page.view === 'done'}
		<Button href={resolve('/(shop)/login')} class="mt-4 w-full">{m.sign_in()}</Button>
	{/if}
</AuthCard>
