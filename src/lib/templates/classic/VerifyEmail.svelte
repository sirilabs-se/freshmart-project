<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { givenPasswordProblem, type Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { AccountForm, Shop, VerifyEmailView } from '../types.ts';
	import { enhanceAccountForm, fieldText, fieldError, formError } from './account-form.ts';
	import AuthCard from './AuthCard.svelte';
	import FormError from './FormError.svelte';
	import NewLinkForm from './NewLinkForm.svelte';

	type Props = { shop: Shop; form: AccountForm | null; page: VerifyEmailView };

	let { shop, form, page }: Props = $props();

	const title = $derived(
		{
			password: m.confirm_title(),
			sent: m.check_email(),
			'bad-link': m.bad_link_title(),
			'new-link': m.new_link_title()
		}[page.view]
	);
	const intro = $derived(
		{
			password: m.confirm_intro(),
			sent: m.confirm_to_finish(),
			'bad-link': m.bad_link_text(),
			'new-link': m.new_link_text()
		}[page.view]
	);

	let checked = $state<Problems | null>(null);
	const passwordError = $derived(fieldError(checked ?? form?.problems ?? {}, 'password'));
	const confirmError = $derived(form?.problem === 'wrong' ? m.wrong_password() : passwordError);

	const confirmSend = enhanceAccountForm(
		(data) => {
			const problem = givenPasswordProblem(fieldText(data, 'password'));
			checked = problem ? { password: problem } : null;
			return !problem;
		},
		() => (checked = null)
	);
	const resend = enhanceAccountForm(() => true);
</script>

<svelte:head>
	<title>{title} | {shop.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<AuthCard
	heading={m.welcome_to({ store: shop.name })}
	text={m.welcome_to_text()}
	points={[m.point_inbox(), m.point_link(), m.point_shop()]}
>
	<div class="text-center">
		<h1 class="text-2xl font-bold tracking-tight">{title}</h1>
		<p class="mt-1 text-sm text-muted">{intro}</p>
	</div>

	{#if page.view === 'password'}
		<form
			method="POST"
			action="?/confirm&token={encodeURIComponent(page.token)}"
			novalidate
			class="mt-4 space-y-3.5"
			{@attach enhance(confirmSend)}
		>
			<FormError message={form?.problem === 'too-many' ? formError(form) : undefined} />
			<input type="hidden" name="token" value={page.token} />
			<div data-password>
				<Field
					label={m.password()}
					icon="lock"
					name="password"
					type="password"
					autocomplete="current-password"
					required
					error={confirmError}
					autofocus={!!confirmError}
				/>
			</div>
			<Button type="submit" class="w-full">{m.confirm_button()}</Button>
		</form>
	{:else if page.view === 'sent'}
		<div class="mt-4 space-y-3">
			<div class="rounded-control border border-brand-200 bg-brand-50 p-3 text-center">
				<Icon name="mail" class="mx-auto size-6 text-brand-800" />
				<p class="mt-1 text-sm text-muted">{m.sent_to()}</p>
				<p class="font-bold wrap-anywhere">{page.email}</p>
			</div>
			<div class="rounded-control border border-brand-200 bg-brand-50 p-3 text-sm">
				<p class="font-semibold">{m.next_steps()}</p>
				<ol class="mt-1 list-inside list-decimal space-y-0.5">
					<li>{m.step_open()}</li>
					<li>{m.step_select()}</li>
					<li>{m.step_password()}</li>
				</ol>
			</div>
			<form method="POST" action="?/link" {@attach enhance(resend)}>
				<FormError message={formError(form)} />
				<input type="hidden" name="email" value={page.email} />
				<Button type="submit" variant="secondary" class="w-full">{m.resend()}</Button>
				<div role="status" class="text-center text-sm">
					{#if form?.resent}<div class="mt-2">{m.resent()}</div>{/if}
				</div>
			</form>
			<p class="text-center text-sm">
				{m.wrong_address()}
				<a href={resolve('/(shop)/register')} class="link">{m.go_back_change()}</a>
			</p>
			<Button href={resolve('/(shop)/login')} class="w-full">{m.back_to_sign_in()}</Button>
		</div>
	{:else}
		<NewLinkForm {form} />
		<p class="mt-4 text-center">
			<a href={resolve('/(shop)/login')} class="link">{m.back_to_sign_in()}</a>
		</p>
	{/if}
</AuthCard>
