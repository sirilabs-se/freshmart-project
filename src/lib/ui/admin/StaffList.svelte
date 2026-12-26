<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import EditorForm from './EditorForm.svelte';

	type Role = 'staff' | 'owner';
	type Props = {
		people: {
			id: string;
			name: string;
			email: string;
			role: Role;
			self: boolean;
			lastActive: string | null;
		}[];
		invites: { id: string; email: string; role: Role; expires: string }[];
		done: 'invited' | 'changed' | 'removed' | 'withdrawn' | 'used' | null;
		failed: {
			values?: { email: string; role: string };
			problem: string;
			minutes?: number;
		} | null;
	};

	let { people, invites, done, failed }: Props = $props();

	let email = $state(untrack(() => failed?.values?.email ?? ''));
	let role = $state(untrack(() => failed?.values?.role ?? 'staff'));
	// An invite that was sent empties the form.
	$effect(() => {
		if (done === 'invited') email = '';
	});

	const roleName = (each: Role) => (each === 'owner' ? m.role_owner() : m.role_staff());
	const doneText = $derived(
		done &&
			{
				invited: m.admin_staff_invited,
				changed: m.admin_product_saved,
				removed: m.admin_staff_removed,
				withdrawn: m.admin_staff_withdrawn,
				used: m.admin_staff_used
			}[done]()
	);
	const problemText = $derived(
		failed &&
			(failed.problem === 'too-many'
				? m.too_many({ minutes: failed.minutes ?? 1 })
				: failed.problem === 'has-role'
					? m.admin_staff_has_role()
					: failed.problem === 'email'
						? m.email_invalid()
						: m.admin_changed())
	);

	let busy = $state(false);
	let lost = $state(false);
	const send: SubmitFunction = ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			lost = result.type === 'error';
			if (!lost) await update({ reset: false });
		};
	};
</script>

<a href={resolve('/admin/settings')} class="link inline-flex min-h-11 items-center">
	{m.admin_nav_settings()}
</a>
<h1 class="text-2xl font-bold tracking-tight">{m.admin_settings_staff()}</h1>

<p role="status" class="mt-2 font-semibold text-brand-800">{doneText}</p>
{#if problemText && failed?.problem !== 'email'}
	<p role="alert" class="card mt-2 max-w-3xl p-4">{problemText}</p>
{/if}

{#if lost}
	<p role="alert" class="error mt-2">{m.admin_product_offline()}</p>
{/if}

<ul class="card mt-2 max-w-3xl divide-y divide-line">
	{#each people as person (person.id)}
		<li class="grid gap-2 p-4">
			<div class="min-w-0 wrap-anywhere">
				<p class="font-bold">{person.name || person.email}</p>
				<p class="text-sm text-muted">{person.email}</p>
				<p class="text-sm text-muted">
					{roleName(person.role)}
					{#if person.lastActive}· {m.admin_staff_last_active({ date: person.lastActive })}{/if}
				</p>
			</div>
			{#if !person.self}
				<div class="flex flex-wrap items-start gap-3">
					<form method="POST" action="?/role" class="flex flex-wrap gap-2" {@attach enhance(send)}>
						<input type="hidden" name="id" value={person.id} />
						<select
							name="role"
							class="field w-auto"
							aria-label={m.admin_staff_role_of({ email: person.email })}
							value={person.role}
						>
							<option value="staff">{m.role_staff()}</option>
							<option value="owner">{m.role_owner()}</option>
						</select>
						<Button type="submit" variant="secondary" disabled={busy}>
							{m.admin_staff_change()}
						</Button>
					</form>
					<details>
						<summary class="link flex min-h-11 cursor-pointer items-center">
							{m.admin_staff_remove()}
						</summary>
						<form method="POST" action="?/remove" class="grid gap-2" {@attach enhance(send)}>
							<input type="hidden" name="id" value={person.id} />
							<p>{m.admin_staff_remove_ask({ email: person.email })}</p>
							<div>
								<Button type="submit" disabled={busy}>{m.admin_staff_remove_yes()}</Button>
							</div>
						</form>
					</details>
				</div>
			{/if}
		</li>
	{/each}
</ul>

{#if invites.length}
	<h2 class="mt-6 text-xl font-bold">{m.admin_staff_open_invites()}</h2>
	<ul class="card mt-2 max-w-3xl divide-y divide-line">
		{#each invites as each (each.id)}
			<li class="grid gap-2 p-4">
				<div class="min-w-0 wrap-anywhere">
					<p class="font-bold">{each.email}</p>
					<p class="text-sm text-muted">
						{roleName(each.role)} · {m.admin_staff_expires({ date: each.expires })}
					</p>
				</div>
				<form method="POST" action="?/resend" class="flex flex-wrap gap-2" {@attach enhance(send)}>
					<input type="hidden" name="id" value={each.id} />
					<Button type="submit" variant="secondary" disabled={busy}>
						{m.admin_staff_resend()}
					</Button>
					<Button type="submit" variant="secondary" formaction="?/withdraw" disabled={busy}>
						{m.admin_staff_withdraw()}
					</Button>
				</form>
			</li>
		{/each}
	</ul>
{/if}

<h2 class="mt-6 text-xl font-bold">{m.admin_staff_invite()}</h2>
<EditorForm dirty={!!email && done !== 'invited'} action="?/invite">
	{#snippet children(sending)}
		<div class="card grid gap-4 p-4">
			<Field
				label={m.email_address()}
				name="email"
				type="email"
				autocomplete="off"
				error={failed?.problem === 'email' ? m.email_invalid() : undefined}
				bind:value={email}
			/>
			<div>
				<label for="invite-role" class="label">{m.admin_staff_role()}</label>
				<select id="invite-role" name="role" class="field" bind:value={role}>
					<option value="staff">{m.role_staff()}</option>
					<option value="owner">{m.role_owner()}</option>
				</select>
			</div>
			<div><Button type="submit" disabled={sending}>{m.admin_staff_send()}</Button></div>
		</div>
	{/snippet}
</EditorForm>
