<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { registerProblems, type Problems } from '#lib/domain/account.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import type { AccountForm, Offer, Shop } from '../types.ts';
	import { enhanceAccountForm, fieldText, fieldError, formError } from './account-form.ts';
	import AuthCard from './AuthCard.svelte';
	import EmailField from './EmailField.svelte';
	import FormError from './FormError.svelte';
	import NewPasswordFields from './NewPasswordFields.svelte';
	import { freeDelivery } from './free-delivery.ts';

	type Props = { shop: Shop; form: AccountForm | null; offer: Offer | null };

	let { shop, form, offer }: Props = $props();

	let checked = $state<Problems | null>(null);
	const problems = $derived(checked ?? form?.problems ?? {});
	const termsError = $derived(fieldError(problems, 'terms'));
	/** The first field with a problem. */
	const first = $derived(Object.keys(problems)[0]);

	// The store's own delivery terms.
	const points = $derived(
		[
			shop.deliveryText,
			freeDelivery(shop.freeDeliveryFromOre, getLocale(), formatAmount),
			m.pay_on_delivery()
		].filter((point) => point !== null)
	);
	const has = (page: 'terms' | 'privacy') => shop.pages.includes(page);

	const send = enhanceAccountForm(
		(data) => {
			const found = registerProblems({
				email: fieldText(data, 'email'),
				password: fieldText(data, 'password'),
				confirmPassword: fieldText(data, 'confirmPassword'),
				terms: data.has('terms')
			});
			checked = Object.keys(found).length ? found : null;
			return !checked;
		},
		() => (checked = null)
	);
</script>

<svelte:head>
	<title>{m.create_account()} | {shop.name}</title>
</svelte:head>

<AuthCard
	heading={m.join_store({ store: shop.name })}
	text={offer ? m.join_text_offer(offer) : m.join_text()}
	{points}
	action={{
		text: m.already_have_account(),
		label: m.sign_in(),
		href: resolve('/(shop)/login')
	}}
>
	<div class="text-center">
		<h1 class="text-2xl font-bold tracking-tight">{m.create_account()}</h1>
		<p class="mt-1 text-sm text-muted">{m.register_intro()}</p>
	</div>
	<form method="POST" novalidate {@attach enhance(send)}>
		<FormError message={checked ? undefined : formError(form)} />
		<div class="mt-3 space-y-3">
			<EmailField value={form?.email} error={fieldError(problems, 'email')} />
			<NewPasswordFields label={m.password()} confirmLabel={m.confirm_password()} {problems} />
			<div>
				<label class="flex min-h-11 items-center gap-3 text-sm">
					<!-- svelte-ignore a11y_autofocus (the first problem gets the focus) -->
					<input
						name="terms"
						type="checkbox"
						value="yes"
						required
						checked={form?.terms}
						aria-invalid={termsError ? 'true' : undefined}
						aria-describedby={termsError ? 'terms-error' : undefined}
						autofocus={first === 'terms'}
						class="size-5 shrink-0"
					/>
					<span>
						{#if has('terms') && has('privacy')}
							{m.accept_terms()}
							<a href={resolve('/(shop)/[page=contentPage]', { page: 'terms' })} class="link">
								{m.terms_link()}
							</a>
							{m.and()}
							<a href={resolve('/(shop)/[page=contentPage]', { page: 'privacy' })} class="link">
								{m.privacy_link()}
							</a>
						{:else}
							{m.accept_terms_plain()}
						{/if}
					</span>
				</label>
				{#if termsError}<p id="terms-error" class="error">{termsError}</p>{/if}
			</div>
			<Button type="submit" class="w-full">{m.create_account()}</Button>
		</div>
	</form>
	<p class="mt-4 text-center md:hidden">
		{m.already_have_account()}
		<a href={resolve('/(shop)/login')} class="link">{m.sign_in()}</a>
	</p>
</AuthCard>
