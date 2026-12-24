<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { addressProblems, formatPostcode, type Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import EmptyState from '#lib/ui/EmptyState.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import type { Address, AddressesForm, AddressesView, Shop } from '../types.ts';
	import { fieldText } from './account-form.ts';
	import AccountNav from './AccountNav.svelte';
	import AddressFields from './AddressFields.svelte';
	import FormError from './FormError.svelte';

	type Done = 'saved' | 'default' | 'deleted';
	type Props = {
		shop: Shop;
		addresses: Address[];
		view: AddressesView;
		form: AddressesForm | null;
		done: Done | null;
	};

	let { shop, addresses, view, form, done }: Props = $props();

	const toasts = getToasts();
	const path = resolve('/(shop)/account/addresses');
	const texts: Record<Done, () => string> = {
		saved: () => m.address_saved(),
		default: () => m.address_default_changed(),
		deleted: () => m.address_deleted()
	};

	// With JavaScript these are dialogs over the list; without it the links lead to pages.
	let editing = $state<{ address: Address | null } | null>(null);
	let deleting = $state<Address | null>(null);
	/** What the dialog's form found, here or on the server. */
	let answer = $state<AddressesForm | null>(null);
	let title = $state<HTMLHeadingElement>();

	function open(event: MouseEvent, show: () => void) {
		// A new tab is still a page.
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		answer = null;
		show();
	}

	/** Back to the list, up to date, with a message. */
	async function finished(done: Done) {
		editing = null;
		deleting = null;
		await goto(path, { refreshAll: true, reset: false });
		toasts.show(texts[done]());
		await tick();
		title?.focus();
	}

	const save: SubmitFunction = ({ formData, formElement, cancel }) => {
		const problems: Problems = addressProblems({
			label: fieldText(formData, 'label'),
			street: fieldText(formData, 'street'),
			details: fieldText(formData, 'details'),
			postcode: fieldText(formData, 'postcode'),
			city: fieldText(formData, 'city')
		});
		const focus = async () => {
			await tick();
			formElement.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus();
		};
		if (Object.keys(problems).length) {
			cancel();
			answer = { problems };
			return focus();
		}
		return async ({ result, update }) => {
			if (result.type === 'redirect') return finished('saved');
			if (result.type !== 'failure') return update();
			answer = result.data as AddressesForm;
			await focus();
		};
	};
	const act =
		(done: Done): SubmitFunction =>
		() =>
		async ({ result, update }) =>
			result.type === 'redirect' ? finished(done) : update();

	/** The page's own form answer, without JavaScript. */
	const problems = $derived(form?.problems ?? {});
	const values = $derived(
		form?.values ??
			(view.name === 'edit'
				? {
						...view.address,
						details: view.address.details ?? '',
						postcode: formatPostcode(view.address.postcode)
					}
				: undefined)
	);
	const heading = $derived(
		{
			list: m.addresses(),
			new: m.new_address(),
			edit: m.edit_address(),
			delete: m.delete_address()
		}[view.name]
	);
</script>

<svelte:head>
	<title>{heading} | {shop.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet lines(address: Address)}
	{address.street}<br />
	{#if address.details}{address.details}<br />{/if}
	{formatPostcode(address.postcode)}
	{address.city}
{/snippet}

{#snippet addressForm(address: Address | null, shown: AddressesForm | null)}
	<input type="hidden" name="id" value={address?.id ?? ''} />
	<FormError message={shown?.problem === 'full' ? m.addresses_full() : undefined} />
	<AddressFields
		values={shown?.values ??
			(address
				? {
						...address,
						details: address.details ?? '',
						postcode: formatPostcode(address.postcode)
					}
				: undefined)}
		problems={shown?.problems ?? {}}
	/>
	<Button type="submit" class="mt-4 w-full">{m.save_address()}</Button>
{/snippet}

{#snippet deleteForm(address: Address)}
	<p>{m.delete_address_text()}</p>
	<p class="mt-3 wrap-anywhere text-muted">{@render lines(address)}</p>
	<input type="hidden" name="id" value={address.id} />
	<Button type="submit" class="mt-5 w-full">{m.delete_address()}</Button>
{/snippet}

<AccountNav>
	<div class="flex flex-wrap items-center justify-between gap-4">
		<h1
			bind:this={title}
			tabindex="-1"
			class="text-3xl font-bold tracking-tight wrap-anywhere sm:text-4xl"
		>
			{heading}
		</h1>
		{#if view.name === 'list'}
			<Button
				href="{path}?new"
				aria-haspopup="dialog"
				onclick={(event: MouseEvent) => open(event, () => (editing = { address: null }))}
			>
				{m.new_address()}
			</Button>
		{/if}
	</div>

	{#if view.name === 'new' || view.name === 'edit'}
		<form
			method="POST"
			action={view.name === 'edit' ? `?edit=${view.address.id}&/save` : '?new&/save'}
			novalidate
			class="card mt-6 max-w-xl p-5 sm:p-6"
		>
			<input type="hidden" name="id" value={view.name === 'edit' ? view.address.id : ''} />
			<FormError message={form?.problem === 'full' ? m.addresses_full() : undefined} />
			<AddressFields {values} {problems} />
			<Button type="submit" class="mt-4 w-full">{m.save_address()}</Button>
		</form>
		<p class="mt-4"><a href={path} class="link">{m.back_to_addresses()}</a></p>
	{:else if view.name === 'delete'}
		<form method="POST" action="?/delete" class="card mt-6 max-w-xl p-5 sm:p-6">
			<h2 class="mb-2 text-lg font-bold wrap-anywhere">{view.address.label}</h2>
			{@render deleteForm(view.address)}
		</form>
		<p class="mt-4"><a href={path} class="link">{m.back_to_addresses()}</a></p>
	{:else}
		{#if done}
			<p role="status" class="mt-4 rounded-control border border-brand-200 bg-brand-50 p-3">
				{texts[done]()}
			</p>
		{/if}
		{#if addresses.length}
			<ul class="mt-6 grid gap-4 md:grid-cols-2">
				{#each addresses as address (address.id)}
					<li class="card flex min-w-0 flex-col p-5 sm:p-6">
						<div class="flex min-h-8 flex-wrap items-center justify-between gap-2">
							<h2 class="text-lg font-bold wrap-anywhere">{address.label}</h2>
							{#if address.isDefault}
								<span
									class="rounded-full bg-brand-100 px-3 py-1 text-sm font-semibold text-brand-800"
								>
									{m.default_address()}
								</span>
							{/if}
						</div>
						<p class="mt-2 grow wrap-anywhere">{@render lines(address)}</p>
						<div class="mt-4 flex flex-wrap items-center gap-2">
							<Button
								href="{path}?edit={address.id}"
								variant="secondary"
								aria-haspopup="dialog"
								aria-label={m.edit_named({ name: address.label })}
								onclick={(event: MouseEvent) => open(event, () => (editing = { address }))}
							>
								{m.edit()}
							</Button>
							{#if !address.isDefault}
								<form method="POST" action="?/setDefault" {@attach enhance(act('default'))}>
									<input type="hidden" name="id" value={address.id} />
									<Button
										type="submit"
										variant="soft"
										aria-label={m.make_default_named({ name: address.label })}
									>
										{m.make_default()}
									</Button>
								</form>
							{/if}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() above -->
							<a
								href="{path}?delete={address.id}"
								class="icon-btn ml-auto text-muted hover:text-danger"
								aria-haspopup="dialog"
								aria-label={m.delete_named({ name: address.label })}
								onclick={(event) => open(event, () => (deleting = address))}
							>
								<Icon name="trash" class="size-5" />
							</a>
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="card mt-6">
				<EmptyState title={m.no_addresses()} text={m.no_addresses_text()} />
			</div>
		{/if}
	{/if}
</AccountNav>

<Dialog
	bind:open={() => !!editing, (open) => open || (editing = null)}
	title={editing?.address ? m.edit_address() : m.new_address()}
>
	{#if editing}
		<form method="POST" action="?/save" novalidate {@attach enhance(save)}>
			{@render addressForm(editing.address, answer)}
		</form>
	{/if}
</Dialog>

<Dialog
	bind:open={() => !!deleting, (open) => open || (deleting = null)}
	title={m.delete_named({ name: deleting?.label ?? '' })}
>
	{#if deleting}
		<form method="POST" action="?/delete" {@attach enhance(act('deleted'))}>
			{@render deleteForm(deleting)}
		</form>
	{/if}
</Dialog>
