<!-- "Where should we deliver?": the saved addresses, or a new one. The choice becomes the default.
Whatever goes wrong is said here, and what is typed stays. -->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { afterNavigate, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		addressProblems,
		formatPostcode,
		normalizedPostcode,
		type Problems
	} from '#lib/domain/account.ts';
	import { getDelivery } from '#lib/delivery-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import type { Address } from '../types.ts';
	import { fieldText } from './account-form.ts';
	import AddressFields from './AddressFields.svelte';

	type Saved = Address & { delivers: boolean };
	type Answer = {
		addresses?: Saved[];
		address?: Address;
		problem?: 'signed-out' | 'gone' | 'full';
		problems?: Problems;
	};

	let { open = $bindable(false) }: { open: boolean } = $props();

	const delivery = getDelivery();
	const toasts = getToasts();

	/** Null until they are fetched. */
	let saved = $state<Saved[] | null>(null);
	let adding = $state(false);
	let selected = $state('');
	let problems = $state<Problems>({});
	let problem = $state<'signed-out' | 'gone' | 'full' | 'no-answer' | null>(null);
	/** A new address's postcode, if the store does not deliver there. */
	let outside = $state<string | null>(null);
	let typed = '';
	/** A choice is on its way: another press adds nothing to it. */
	let sending = false;
	let box = $state<HTMLDivElement>();

	afterNavigate(() => (open = false));

	// Each opening starts again, with the addresses as they are now.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			saved = null;
			adding = false;
			problems = {};
			problem = null;
			outside = null;
			typed = '';
			void load();
		});
	});

	async function ask(init?: RequestInit): Promise<Answer | null> {
		try {
			const reply = await fetch(resolve('/(shop)/delivery-address'), init);
			const found = (await reply.json()) as Answer;
			return reply.ok || found.problem || found.problems ? found : null;
		} catch {
			return null;
		}
	}

	const focus = async (selector: string) => {
		await tick();
		box?.querySelector<HTMLElement>(selector)?.focus();
	};

	async function load() {
		const found = await ask();
		if (!found?.addresses) {
			problem = found?.problem ?? 'no-answer';
			return focus('[data-problem]');
		}
		saved = found.addresses;
		selected = (saved.find((address) => address.isDefault) ?? saved[0])?.id ?? '';
		// Without any address the form for a new one is all there is.
		adding = !saved.length;
		await focus(adding ? 'input[name="label"]' : 'input[type="radio"]:checked');
	}

	async function send(body: FormData) {
		if (sending) return;
		sending = true;
		problem = null;
		problems = {};
		const found = await ask({ method: 'POST', body });
		sending = false;
		if (found?.address) return done(found.address);
		problems = found?.problems ?? {};
		if (!found?.problems) problem = found?.problem ?? 'no-answer';
		if (problem === 'gone') {
			// The list is out of date.
			const again = await ask();
			if (again?.addresses) {
				saved = again.addresses;
				selected = saved[0]?.id ?? '';
				adding = adding || !saved.length;
			}
		}
		await focus('[aria-invalid="true"], [data-problem]');
	}

	async function done(address: Address) {
		open = false;
		delivery.chosen = address;
		toasts.show(m.deliver_done({ street: address.street }));
		await refreshAll();
	}

	function choose(event: SubmitEvent) {
		event.preventDefault();
		const body = new FormData();
		body.set('id', selected);
		void send(body);
	}

	function add(event: SubmitEvent) {
		event.preventDefault();
		const body = new FormData(event.currentTarget as HTMLFormElement);
		const found = addressProblems({
			label: fieldText(body, 'label'),
			street: fieldText(body, 'street'),
			details: fieldText(body, 'details'),
			postcode: fieldText(body, 'postcode'),
			city: fieldText(body, 'city')
		});
		if (Object.keys(found).length) {
			problem = null;
			problems = found;
			void focus('[aria-invalid="true"]');
		} else void send(body);
	}

	/** Says before saving that the store does not deliver there. */
	async function check(event: Event) {
		const input = event.target as HTMLInputElement;
		if (input.name !== 'postcode') return;
		const postcode = normalizedPostcode(input.value);
		typed = postcode ?? '';
		outside = null;
		if (!postcode) return;
		const body = new FormData();
		body.set('postcode', postcode);
		const delivers = await fetch(resolve('/(shop)/checkout/area'), { method: 'POST', body })
			.then(async (reply) =>
				reply.ok ? ((await reply.json()) as { delivers: boolean }).delivers : null
			)
			.catch(() => null);
		// Another postcode may have been typed meanwhile.
		if (delivers === false && typed === postcode) outside = postcode;
	}

	/** Back to this page afterwards. */
	const signIn = $derived(
		`${resolve('/(shop)/login')}?next=${encodeURIComponent(page.url.pathname)}`
	);
	const notThere = (postcode: string) => m.checkout_area({ postcode: formatPostcode(postcode) });
	const text = $derived(
		problem &&
			{
				'signed-out': m.deliver_signed_out,
				gone: m.deliver_gone,
				full: m.addresses_full,
				'no-answer': m.deliver_no_answer
			}[problem]()
	);
</script>

<Dialog bind:open title={m.deliver_title()}>
	<div bind:this={box}>
		{#if text}
			<div
				role="alert"
				tabindex="-1"
				data-problem
				class="mb-4 rounded-control border border-danger p-4 font-medium text-danger"
			>
				<p>{text}</p>
				{#if problem === 'signed-out'}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- only a query -->
					<a href={signIn} class="link">{m.sign_in()}</a>
				{:else if problem === 'no-answer' && !saved}
					<Button variant="secondary" class="mt-3" onclick={() => ((problem = null), void load())}>
						{m.deliver_retry()}
					</Button>
				{/if}
			</div>
		{/if}

		{#if !saved}
			{#if !problem}<p role="status" class="text-muted">{m.deliver_loading()}</p>{/if}
		{:else}
			<form novalidate onsubmit={choose} hidden={adding}>
				<fieldset class="space-y-3">
					<legend class="sr-only">{m.checkout_saved()}</legend>
					{#each saved as address (address.id)}
						<label class="choice">
							<input type="radio" name="id" value={address.id} bind:group={selected} />
							<span class="min-w-0 wrap-anywhere">
								<span class="block font-semibold">{address.label}</span>
								<span class="block text-sm text-muted">
									{[
										address.street,
										address.details,
										`${formatPostcode(address.postcode)} ${address.city}`
									]
										.filter(Boolean)
										.join(', ')}
								</span>
								{#if !address.delivers}
									<span class="block text-sm font-semibold text-danger">
										{notThere(address.postcode)}
									</span>
								{/if}
							</span>
						</label>
					{/each}
				</fieldset>
				<Button type="submit" class="mt-5 w-full">{m.deliver_here()}</Button>
				<Button
					variant="secondary"
					class="mt-3 w-full"
					onclick={() => ((adding = true), void focus('input[name="label"]'))}
				>
					{m.deliver_new()}
				</Button>
				<p class="mt-2 text-center">
					<a
						href={resolve('/(shop)/account/addresses')}
						class="link inline-flex min-h-11 items-center"
					>
						{m.deliver_edit()}
					</a>
				</p>
			</form>
			<form novalidate onsubmit={add} oninput={check} hidden={!adding}>
				<AddressFields values={undefined} {problems} prefix="delivery-" />
				<p role="status" class="mt-3 font-semibold text-danger empty:hidden">
					{outside ? notThere(outside) : ''}
				</p>
				<Button type="submit" class="mt-4 w-full">{m.deliver_save()}</Button>
				{#if saved.length}
					<Button
						variant="secondary"
						class="mt-3 w-full"
						onclick={() => ((adding = false), void focus('input[type="radio"]:checked'))}
					>
						{m.deliver_back()}
					</Button>
				{/if}
			</form>
		{/if}
	</div>
</Dialog>
