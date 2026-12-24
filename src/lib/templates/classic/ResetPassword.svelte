<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { newPasswordProblems, type Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import type { AccountForm, ResetPasswordView, Shop } from '../types.ts';
	import { enhanceAccountForm, fieldText, formError } from './account-form.ts';
	import AuthCard from './AuthCard.svelte';
	import FormError from './FormError.svelte';
	import NewPasswordFields from './NewPasswordFields.svelte';

	type Props = { shop: Shop; form: AccountForm | null; page: ResetPasswordView };

	let { shop, form, page }: Props = $props();

	let checked = $state<Problems | null>(null);
	const problems = $derived(checked ?? form?.problems ?? {});

	const title = $derived(
		{
			password: m.new_password_title(),
			'bad-link': m.bad_link_title(),
			done: m.changed_title()
		}[page.view]
	);
	const intro = $derived(
		{
			password: m.new_password_intro(),
			'bad-link': m.bad_reset_link_text(),
			done: m.changed_intro()
		}[page.view]
	);
	const side = $derived(
		page.view === 'done'
			? {
					heading: m.done_heading(),
					text: m.done_text(),
					points: [m.done_saved(), m.done_link(), m.done_sign_in()]
				}
			: {
					heading: m.new_password_title(),
					text: m.new_password_text(),
					points: [m.rule_length(), m.rule_uppercase(), m.rule_number(), m.rule_special()],
					note: { title: m.security_title(), text: m.security_text() }
				}
	);

	const send = enhanceAccountForm(
		(data) => {
			const found = newPasswordProblems({
				password: fieldText(data, 'password'),
				confirmPassword: fieldText(data, 'confirmPassword')
			});
			checked = Object.keys(found).length ? found : null;
			return !checked;
		},
		() => (checked = null)
	);
</script>

<svelte:head>
	<title>{title} | {shop.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<AuthCard {...side} icon="key">
	<div class="text-center">
		<h1 class="text-2xl font-bold tracking-tight">{title}</h1>
		<p class="mt-1 text-sm text-muted">{intro}</p>
	</div>

	{#if page.view === 'password'}
		<form
			method="POST"
			action="?token={encodeURIComponent(page.token)}"
			novalidate
			{@attach enhance(send)}
		>
			<FormError message={checked ? undefined : formError(form)} />
			<input type="hidden" name="token" value={page.token} />
			<div class="mt-4 space-y-4">
				<NewPasswordFields
					label={m.new_password()}
					confirmLabel={m.confirm_password()}
					{problems}
				/>
				<Button type="submit" class="w-full">{m.reset_password()}</Button>
			</div>
		</form>
		<p class="mt-4 text-center">
			<a href={resolve('/(shop)/login')} class="link">{m.back_to_sign_in()}</a>
		</p>
	{:else if page.view === 'done'}
		<Button href={resolve('/(shop)/login')} class="mt-4 w-full">{m.sign_in()}</Button>
	{:else}
		<Button href={resolve('/(shop)/forgot-password')} class="mt-4 w-full">{m.send_link()}</Button>
		<p class="mt-4 text-center">
			<a href={resolve('/(shop)/login')} class="link">{m.back_to_sign_in()}</a>
		</p>
	{/if}
</AuthCard>
