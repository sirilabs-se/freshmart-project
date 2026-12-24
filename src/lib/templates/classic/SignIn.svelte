<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { signInProblems, type Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import type { AccountForm, Shop } from '../types.ts';
	import { enhanceAccountForm, fieldText, fieldError, formError } from './account-form.ts';
	import AuthCard from './AuthCard.svelte';
	import EmailField from './EmailField.svelte';
	import FormError from './FormError.svelte';

	let { shop, form, next }: { shop: Shop; form: AccountForm | null; next: string } = $props();

	// Problems found here, before anything is sent. Without JavaScript the server finds them.
	let checked = $state<Problems | null>(null);
	const problems = $derived(checked ?? form?.problems ?? {});
	const passwordError = $derived(fieldError(problems, 'password'));

	const send = enhanceAccountForm(
		(data) => {
			const found = signInProblems({
				email: fieldText(data, 'email'),
				password: fieldText(data, 'password')
			});
			checked = Object.keys(found).length ? found : null;
			return !checked;
		},
		() => (checked = null)
	);
</script>

<svelte:head>
	<title>{m.sign_in()} | {shop.name}</title>
</svelte:head>

<AuthCard
	heading={m.welcome_back()}
	text={m.sign_in_aside()}
	action={{
		text: m.new_to({ store: shop.name }),
		label: m.create_new_account(),
		href: resolve('/(shop)/register')
	}}
>
	<div class="text-center">
		<h1 class="text-2xl font-bold tracking-tight">{m.sign_in()}</h1>
		<p class="mt-1 text-sm text-muted">{m.sign_in_intro()}</p>
	</div>
	<form method="POST" novalidate class="mt-4" {@attach enhance(send)}>
		<FormError message={checked ? undefined : formError(form)} />
		<input type="hidden" name="next" value={next} />
		<div class="mt-4 space-y-3.5">
			<EmailField value={form?.email} error={fieldError(problems, 'email')} />
			<div data-password>
				<Field
					label={m.password()}
					icon="lock"
					name="password"
					type="password"
					autocomplete="current-password"
					required
					error={passwordError}
					autofocus={!!passwordError && !problems.email}
				/>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-x-4 text-sm">
				<label class="flex min-h-11 items-center gap-3">
					<input
						name="remember"
						type="checkbox"
						value="yes"
						checked={form?.remember}
						class="size-5 shrink-0"
					/>
					<span>{m.remember_me()}</span>
				</label>
				<a href={resolve('/(shop)/forgot-password')} class="link inline-flex min-h-11 items-center">
					{m.forgot_password()}
				</a>
			</div>
			<Button type="submit" class="w-full">{m.sign_in()}</Button>
		</div>
	</form>
	<p class="mt-4 text-center md:hidden">
		{m.new_to({ store: shop.name })}
		<a href={resolve('/(shop)/register')} class="link">{m.create_an_account()}</a>
	</p>
</AuthCard>
