<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { SubmitFunction } from '$app/forms';
	import {
		changePasswordProblems,
		deleteAccountProblems,
		detailsProblems,
		maxLengths,
		type Problems
	} from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import type { Profile, ProfileForm, Shop } from '../types.ts';
	import { enhanceAccountForm, fieldError, fieldText, formError } from './account-form.ts';
	import AccountNav from './AccountNav.svelte';
	import FormError from './FormError.svelte';
	import NewPasswordFields from './NewPasswordFields.svelte';

	type Props = {
		shop: Shop;
		profile: Profile;
		form: ProfileForm | null;
		done: 'details' | 'password' | null;
	};

	let { shop, profile, form, done }: Props = $props();

	const toasts = getToasts();
	type Section = ProfileForm['section'];

	// Problems found here, before anything is sent. Without JavaScript the server finds them.
	let checked = $state<Partial<Record<Section, Problems | null>>>({});
	const problems = (section: Section): Problems =>
		checked[section] ?? (form?.section === section ? (form.problems ?? {}) : {});
	const details = $derived(problems('details'));
	const password = $derived(problems('password'));
	const remove = $derived(problems('delete'));
	const values = $derived(form?.section === 'details' ? form.values : undefined);

	const messageFor = (section: Section) => {
		if (form?.section !== section || checked[section]) return undefined;
		if (form.problem === 'staff') return m.delete_refused();
		return formError(form);
	};

	/**
	 * The shared sending of account forms, with a toast when it worked: the server then redirects
	 * to this page with a note that only a page without JavaScript needs.
	 */
	function send(
		section: Section,
		rules: (data: FormData) => Problems,
		saved?: () => string
	): SubmitFunction {
		const shared = enhanceAccountForm(
			(data) => {
				const found = rules(data);
				checked[section] = Object.keys(found).length ? found : null;
				return !checked[section];
			},
			() => (checked[section] = null)
		);
		return async (input) => {
			const after = await shared(input);
			return async (reply) => {
				if (reply.result.type !== 'redirect' || !saved) return after?.(reply);
				await goto(resolve('/(shop)/account/profile'), { refreshAll: true, reset: false });
				if (section === 'password') {
					reply.formElement.reset();
					for (const input of reply.formElement.querySelectorAll('input')) {
						input.dispatchEvent(new Event('input', { bubbles: true }));
					}
				}
				toasts.show(saved());
			};
		};
	}

	const sendDetails = send(
		'details',
		(data) =>
			detailsProblems({
				firstName: fieldText(data, 'firstName'),
				lastName: fieldText(data, 'lastName'),
				phone: fieldText(data, 'phone')
			}),
		() => m.details_saved()
	);
	const sendPassword = send(
		'password',
		(data) =>
			changePasswordProblems({
				current: fieldText(data, 'current'),
				password: fieldText(data, 'password'),
				confirmPassword: fieldText(data, 'confirmPassword')
			}),
		() => m.password_changed()
	);
	// Deleting leaves the page, so the redirect is simply followed.
	const sendDelete = send('delete', (data) =>
		deleteAccountProblems({ deletePassword: fieldText(data, 'deletePassword') })
	);
</script>

<svelte:head>
	<title>{m.profile()} | {shop.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet saved(text: string)}
	<p role="status" class="mb-4 rounded-control border border-brand-200 bg-brand-50 p-3 font-medium">
		{text}
	</p>
{/snippet}

<AccountNav>
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">{m.profile()}</h1>
	<div class="mt-6 max-w-2xl space-y-5">
		<section class="card p-5 sm:p-6" aria-labelledby="details-title">
			<h2 id="details-title" class="mb-4 text-xl font-bold">{m.your_details()}</h2>
			{#if done === 'details'}{@render saved(m.details_saved())}{/if}
			<form method="POST" action="?/details" novalidate {@attach enhance(sendDetails)}>
				<div class="grid gap-5 sm:grid-cols-2">
					<Field
						label={m.first_name()}
						name="firstName"
						autocomplete="given-name"
						required
						maxlength={maxLengths.firstName}
						value={values?.firstName ?? profile.firstName}
						error={fieldError(details, 'firstName')}
						autofocus={!!details.firstName}
					/>
					<Field
						label={m.last_name()}
						name="lastName"
						autocomplete="family-name"
						required
						maxlength={maxLengths.lastName}
						value={values?.lastName ?? profile.lastName}
						error={fieldError(details, 'lastName')}
						autofocus={!!details.lastName && !details.firstName}
					/>
					<Field
						label={m.email()}
						name="email"
						type="email"
						value={profile.email}
						hint={m.email_fixed()}
						disabled
					/>
					<Field
						label={m.phone()}
						name="phone"
						type="tel"
						autocomplete="tel"
						required
						maxlength={maxLengths.phone}
						value={values?.phone ?? profile.phone}
						error={fieldError(details, 'phone')}
						autofocus={!!details.phone && !details.firstName && !details.lastName}
					/>
				</div>
				<Button type="submit" class="mt-5">{m.save_details()}</Button>
			</form>
		</section>

		<section class="card p-5 sm:p-6" aria-labelledby="password-title">
			<h2 id="password-title" class="mb-4 text-xl font-bold">{m.change_password()}</h2>
			{#if done === 'password'}{@render saved(m.password_changed())}{/if}
			<form
				method="POST"
				action="?/password"
				novalidate
				class="max-w-md"
				{@attach enhance(sendPassword)}
			>
				<FormError message={messageFor('password')} />
				<div class="mt-4 space-y-5">
					<div data-password>
						<Field
							label={m.current_password()}
							icon="lock"
							name="current"
							type="password"
							autocomplete="current-password"
							required
							error={fieldError(password, 'current')}
							autofocus={!!password.current}
						/>
						<a
							href={resolve('/(shop)/forgot-password')}
							class="link inline-flex min-h-11 items-center text-sm"
						>
							{m.forgot_password()}
						</a>
					</div>
					<NewPasswordFields
						label={m.new_password()}
						confirmLabel={m.confirm_password()}
						problems={password}
					/>
					<Button type="submit">{m.change_password()}</Button>
				</div>
			</form>
		</section>

		{#if profile.canDelete}
			<section class="card p-5 sm:p-6" aria-labelledby="delete-title">
				<h2 id="delete-title" class="text-xl font-bold">{m.delete_account()}</h2>
				<p class="mt-2 text-muted">{m.delete_account_text()}</p>
				<form
					method="POST"
					action="?/delete"
					novalidate
					class="max-w-md"
					{@attach enhance(sendDelete)}
				>
					<FormError message={messageFor('delete')} />
					<div class="mt-4 space-y-5">
						<div data-password>
							<Field
								label={m.delete_password()}
								icon="lock"
								name="deletePassword"
								type="password"
								autocomplete="current-password"
								required
								error={fieldError(remove, 'deletePassword')}
								autofocus={!!remove.deletePassword}
							/>
						</div>
						<Button type="submit" variant="secondary" class="text-danger">
							{m.delete_account()}
						</Button>
					</div>
				</form>
			</section>
		{/if}
	</div>
</AccountNav>
