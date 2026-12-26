<!-- One store, and the invite of its first owner. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import { createSender } from './sender.svelte.ts';

	type Props = {
		store: {
			id: string;
			name: string;
			address: string;
			href: string;
			status: 'active' | 'suspended';
		};
		owner:
			| { hasOwner: true }
			| { hasOwner: false; invite: { email: string; works: boolean; until: string } | null };
		/** What became of the invite just sent. */
		sent: 'sent' | 'failed' | null;
		form: {
			email?: string;
			emailProblem?: 'empty' | 'invalid';
			problem?: 'has-owner' | 'has-role' | 'failed' | 'too-many' | 'done';
			minutes?: number;
		} | null;
	};

	let { store, owner, sent, form }: Props = $props();

	const sender = createSender();
	const action = $derived(resolve('/platform/stores/[id]', { id: store.id }));
	const emailError = $derived(
		form?.emailProblem && (form.emailProblem === 'empty' ? m.email_empty() : m.email_invalid())
	);
	const problem = $derived(
		sender.lost
			? m.platform_offline()
			: form?.problem === 'has-owner'
				? m.platform_invite_has_owner()
				: form?.problem === 'has-role'
					? m.platform_invite_has_role()
					: form?.problem === 'too-many'
						? m.too_many({ minutes: form.minutes ?? 1 })
						: form?.problem === 'failed' || (sent === 'failed' && !form)
							? m.platform_invite_failed()
							: undefined
	);
</script>

<svelte:head>
	<title>{store.name} | {m.platform_title()}</title>
</svelte:head>

<main class="mx-auto grid max-w-2xl gap-4 px-4 py-6">
	<a href={resolve('/platform')} class="link inline-flex min-h-11 items-center justify-self-start">
		{m.platform_back()}
	</a>
	<h1 class="text-3xl font-bold tracking-tight wrap-anywhere">{store.name}</h1>
	<dl class="card grid gap-3 p-5">
		<div>
			<dt class="text-sm text-muted">{m.platform_address()}</dt>
			<dd class="wrap-anywhere">
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another hostname -->
				<a href={store.href} class="link">{store.address}</a>
			</dd>
		</div>
		<div>
			<dt class="text-sm text-muted">{m.platform_status()}</dt>
			<dd class="font-semibold">
				{store.status === 'active' ? m.platform_active() : m.platform_suspended()}
			</dd>
		</div>
	</dl>

	<section aria-labelledby="owner" class="card grid gap-4 p-5">
		<h2 id="owner" class="text-xl font-bold">{m.platform_owner()}</h2>
		<p role="status" class="font-semibold text-brand-800">
			{#if sent === 'sent' && !form}{m.platform_invite_sent()}{/if}
		</p>
		{#if problem}
			<p role="alert" tabindex="-1" class="error">{problem}</p>
		{/if}
		{#if owner.hasOwner}
			<p>{m.platform_owner_has()}</p>
		{:else}
			<p>{m.platform_owner_none()}</p>
			{#if owner.invite}
				<p class="wrap-anywhere">
					{owner.invite.works
						? m.platform_invited({ email: owner.invite.email, date: owner.invite.until })
						: m.platform_invite_expired({ email: owner.invite.email })}
				</p>
				<form method="POST" action="{action}?/again" {@attach enhance(sender.send)}>
					<Button type="submit" variant="secondary">{m.platform_send_again()}</Button>
				</form>
			{/if}
			<form
				method="POST"
				action="{action}?/invite"
				novalidate
				class="grid gap-3"
				{@attach enhance(sender.send)}
			>
				<Field
					label={m.platform_other_email()}
					name="email"
					type="email"
					autocomplete="off"
					required
					value={form?.email ?? ''}
					error={emailError}
				/>
				<div><Button type="submit">{m.platform_send_invite()}</Button></div>
			</form>
		{/if}
	</section>
</main>
