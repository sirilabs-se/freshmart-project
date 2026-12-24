<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { emailProblem, type Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { AccountForm, Shop } from '../types.ts';
	import { enhanceAccountForm, fieldError, fieldText, formError } from './account-form.ts';
	import AuthCard from './AuthCard.svelte';
	import EmailField from './EmailField.svelte';
	import FormError from './FormError.svelte';

	type Props = { shop: Shop; form: AccountForm | null; sentTo: string | null };

	let { shop, form, sentTo }: Props = $props();

	let checked = $state<Problems | null>(null);
	const problems = $derived(checked ?? form?.problems ?? {});
	const title = $derived(sentTo ? m.check_email() : m.reset_title());
	// Someone signed in goes back to the profile, and has an account already.
	const signedIn = $derived(!!page.data.account);
	const back = $derived(
		signedIn
			? { label: m.back_to_profile(), href: resolve('/(shop)/account/profile') }
			: { label: m.back_to_sign_in(), href: resolve('/(shop)/login') }
	);

	const send = enhanceAccountForm(
		(data) => {
			const problem = emailProblem(fieldText(data, 'email'));
			checked = problem ? { email: problem } : null;
			return !problem;
		},
		() => (checked = null)
	);
	const resend = enhanceAccountForm(() => true);
</script>

<svelte:head>
	<title>{title} | {shop.name}</title>
</svelte:head>

<AuthCard
	heading={sentTo ? m.reset_sent_heading() : m.forgot_heading()}
	text={sentTo ? m.reset_sent_text() : m.forgot_text()}
	points={sentTo
		? [m.point_inbox(), m.point_reset_link(), m.point_new_password()]
		: [m.point_email(), m.point_email_link(), m.point_new_password()]}
	action={signedIn
		? undefined
		: {
				text: m.new_to({ store: shop.name }),
				label: m.create_new_account(),
				href: resolve('/(shop)/register')
			}}
>
	<div class="text-center">
		<h1 class="text-2xl font-bold tracking-tight">{title}</h1>
		<p class="mt-1 text-sm text-muted">{sentTo ? m.check_reset_intro() : m.reset_intro()}</p>
	</div>

	{#if sentTo}
		<div class="mt-4 space-y-3">
			<div class="rounded-control border border-brand-200 bg-brand-50 p-3 text-center">
				<Icon name="mail" class="mx-auto size-6 text-brand-800" />
				<p class="mt-1 text-sm text-muted">{m.reset_sent_to()}</p>
				<p class="font-bold wrap-anywhere">{sentTo}</p>
			</div>
			<div class="rounded-control border border-brand-200 bg-brand-50 p-3 text-sm">
				<p class="font-semibold">{m.next_steps()}</p>
				<ol class="mt-1 list-inside list-decimal space-y-0.5">
					<li>{m.step_open()}</li>
					<li>{m.step_select_reset()}</li>
					<li>{m.step_new_password()}</li>
				</ol>
			</div>
			<p class="flex items-center justify-center gap-2 text-sm">
				<Icon name="clock" class="size-4 shrink-0" />{m.link_one_hour()}
			</p>
			<form method="POST" action="?sent" {@attach enhance(resend)}>
				<FormError message={formError(form)} />
				<input type="hidden" name="email" value={sentTo} />
				<Button type="submit" variant="secondary" class="w-full">{m.resend_reset()}</Button>
				<div role="status" class="text-center text-sm">
					{#if form?.resent}<div class="mt-2">{m.resent()}</div>{/if}
				</div>
			</form>
			<Button href={back.href} class="w-full">{back.label}</Button>
		</div>
	{:else}
		<form method="POST" novalidate class="mt-4" {@attach enhance(send)}>
			<FormError message={checked ? undefined : formError(form)} />
			<div class="space-y-4">
				<EmailField value={form?.email} error={fieldError(problems, 'email')} />
				<div class="rounded-control border border-brand-200 bg-brand-50 p-3 text-sm">
					<p class="font-semibold">{m.what_happens()}</p>
					<ul class="mt-1 list-inside list-disc space-y-0.5">
						<li>{m.happens_email()}</li>
						<li>{m.link_one_hour()}</li>
						<li>{m.happens_open()}</li>
					</ul>
				</div>
				<Button type="submit" class="w-full">{m.send_reset()}</Button>
			</div>
		</form>
		<p class="mt-4 text-center">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() above -->
			<a href={back.href} class="link">{back.label}</a>
		</p>
	{/if}
</AuthCard>
