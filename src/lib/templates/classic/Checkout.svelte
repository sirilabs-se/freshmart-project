<!-- The checkout: address, contact, note, delivery, payment and the summary, in one form. It
works without JavaScript; with it the postcode is checked as it is typed. -->
<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { getDelivery } from '#lib/delivery-state.svelte.ts';
	import { getCart } from '#lib/cart-state.svelte.ts';
	import {
		formatPostcode,
		maxAddresses,
		maxLengths,
		normalizedPostcode,
		sameAddress,
		type Problems
	} from '#lib/domain/account.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { formatTime } from '#lib/domain/format-date.ts';
	import { changesSince, orderProblems, seenOf, type OrderChange } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import type { CartView, CheckoutForm, CheckoutPage, Shop } from '../types.ts';
	import { fieldError } from './account-form.ts';
	import EmptyCart from './EmptyCart.svelte';

	type Props = { shop: Shop; page: CheckoutPage; form: CheckoutForm | null };

	let { shop, page, form }: Props = $props();

	const cart = getCart();
	const delivery = getDelivery();
	const amount = (ore: number) => formatAmount(ore, getLocale());
	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);

	// One order per key: it stays while the page does, also when the page's data is read again.
	// svelte-ignore state_referenced_locally
	const key = form?.key ?? page.key;

	// What the page shows, and sends back as seen. An answer of the server replaces it with its own
	// list of changes. Any other newer cart, from the drawer or because the page's data was read
	// again, is compared with it, so that whatever is new is listed.
	// svelte-ignore state_referenced_locally
	let shown = $state.raw<CartView>(form?.cart ?? page.current);
	// svelte-ignore state_referenced_locally
	let changes = $state.raw<OrderChange[]>(form?.changes ?? []);
	$effect.pre(() => {
		if (!form) return;
		const { cart: answered, changes: listed } = form;
		shown = answered;
		changes = listed;
	});
	$effect.pre(() => {
		const live = cart.view;
		untrack(() => {
			if (live.readAt <= shown.readAt) return;
			const names = new Map(shown.lines.map((line) => [line.productId, line.name]));
			const found = changesSince(seenOf(shown), live, (id) => names.get(id) ?? '');
			shown = live;
			if (found.length) changes = found;
		});
	});

	// What is typed stays, whatever the server answers.
	// svelte-ignore state_referenced_locally
	let values = $state({ ...(form?.values ?? page.initial) });
	// What the page's own check found before anything was sent.
	let checked = $state<Problems | null>(null);
	// The order or the removal got no answer: it may or may not have been made.
	let lost = $state<'order' | 'remove' | null>(null);
	let interactive = $state(false);
	onMount(() => (interactive = true));

	// The offer to save the address: not for one that is saved already, or when there is no room.
	const isSaved = $derived(page.addresses.some((address) => sameAddress(address, values)));
	const hasRoom = $derived(page.signedIn && page.addresses.length < maxAddresses);
	// Without JavaScript the page cannot follow what is typed, so the offer stays.
	const offerSave = $derived(hasRoom && !(interactive && isSaved));

	const refusal = $derived(form?.refusal);
	const problems: Problems = $derived(
		checked ?? (refusal?.reason === 'invalid' ? refusal.problems : {})
	);

	// Whether the store delivers, for the postcode it was asked about.
	// svelte-ignore state_referenced_locally
	let asked = $state({
		postcode: normalizedPostcode((form?.values ?? page.initial).postcode),
		delivers: form ? form.delivers : page.delivers
	});
	$effect.pre(() => {
		if (!form) return;
		const { values: sent, delivers } = form;
		asked = { postcode: normalizedPostcode(sent.postcode), delivers };
	});
	const postcode = $derived(normalizedPostcode(values.postcode));
	const outside = $derived(asked.postcode === postcode && asked.delivers === false);
	const areaText = $derived(
		outside && postcode ? m.checkout_area({ postcode: formatPostcode(postcode) }) : undefined
	);

	async function ask() {
		const wanted = normalizedPostcode(values.postcode);
		if (!wanted || wanted === asked.postcode) return;
		const body = new FormData();
		body.set('postcode', wanted);
		const delivers = await fetch(resolve('/(shop)/checkout/area'), { method: 'POST', body })
			.then(async (reply) =>
				reply.ok ? ((await reply.json()) as { delivers: boolean }).delivers : null
			)
			.catch(() => null);
		// Another postcode may have been typed meanwhile.
		if (delivers !== null && normalizedPostcode(values.postcode) === wanted) {
			asked = { postcode: wanted, delivers };
		}
	}

	function choose() {
		const address = page.addresses.find((known) => known.id === values.saved);
		if (!address) return;
		const { street, details, postcode: chosen, city } = address;
		Object.assign(values, { street, details: details ?? '', postcode: chosen, city });
		void ask();
	}

	// Another address chosen in the header: the fields follow, and everything else stays.
	const before = delivery.chosen;
	$effect(() => {
		const chosen = delivery.chosen;
		if (!chosen || chosen === before) return;
		untrack(() => {
			const { id: saved, street, details, postcode: there, city } = chosen;
			Object.assign(values, { saved, street, details: details ?? '', postcode: there, city });
			void ask();
		});
	});

	const unavailable = $derived(shown.lines.filter((line) => line.unitPriceOre === null));
	const lines = $derived(shown.lines.filter((line) => line.unitPriceOre !== null));
	const seen = $derived(JSON.stringify(seenOf(shown)));

	function changeText(change: OrderChange) {
		if (!('before' in change)) {
			const { name } = change;
			return change.kind === 'added' ? m.change_added({ name }) : m.change_gone({ name });
		}
		if (change.kind === 'quantity') return m.change_quantity(change);
		const before = amount(change.before);
		const after = amount(change.after);
		if (change.kind === 'price') return m.change_price({ name: change.name, before, after });
		return {
			discount: m.change_discount,
			delivery: m.change_delivery,
			total: m.change_total
		}[change.kind]({ before, after });
	}

	/** What is wrong with the order as a whole. */
	const message = $derived.by(() => {
		if (refusal?.reason === 'too-many') {
			return m.checkout_too_many({ time: formatTime(refusal.retryAt, getLocale()) });
		}
		if (refusal?.reason === 'empty') return m.checkout_empty();
		if (changes.length || refusal?.reason === 'changed') return m.checkout_changed();
		if (refusal?.reason === 'invalid' && refusal.problems.key) return m.checkout_failed_fields();
		return undefined;
	});

	const promoText = $derived(
		shown.promo?.problem
			? {
					unknown: m.code_unknown,
					expired: m.code_expired,
					'sign-in': m.code_sign_in,
					'not-first': m.code_not_first
				}[shown.promo.problem]()
			: undefined
	);

	const has = (slug: 'terms' | 'privacy') => shop.pages.includes(slug);

	const emptyName = $derived(problems.name === 'empty' ? m.checkout_name_empty() : undefined);

	const focusProblem = () =>
		document.querySelector<HTMLElement>('[data-problem], [aria-invalid="true"]')?.focus();

	const contact = $derived([
		{
			name: 'name',
			label: m.checkout_name(),
			autocomplete: 'name',
			type: 'text',
			hint: undefined,
			error: emptyName ?? fieldError(problems, 'name'),
			wide: true
		},
		{
			name: 'email',
			label: m.email(),
			autocomplete: 'email',
			type: 'email',
			hint: m.checkout_email_hint(),
			error: fieldError(problems, 'email'),
			wide: false
		},
		{
			name: 'phone',
			label: m.phone(),
			autocomplete: 'tel',
			type: 'tel',
			hint: page.texts ? m.checkout_phone_hint_texts() : m.checkout_phone_hint(),
			error: fieldError(problems, 'phone'),
			wide: false
		}
	] as const);
</script>

<div class="shell pt-4 lg:pt-6">
	<nav aria-label={m.checkout_breadcrumb()} class="text-sm text-muted">
		<ol class="flex items-center gap-2">
			<li>
				<a
					href={resolve('/(shop)/cart')}
					class="inline-flex min-h-11 items-center underline-offset-4 hover:text-brand-800 hover:underline"
				>
					{m.cart_title()}
				</a>
			</li>
			<li aria-hidden="true">/</li>
			<li aria-current="page">{m.checkout_title()}</li>
		</ol>
	</nav>
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">{m.checkout_title()}</h1>

	{#if !shown.lines.length && !form && !lost}
		<div class="card mt-6"><EmptyCart {shop} /></div>
	{:else}
		<div class="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_24rem] lg:gap-8">
			<form
				id="checkout-form"
				method="POST"
				action="?/order"
				novalidate
				class="min-w-0 space-y-5"
				{@attach enhance(({ formData, action, cancel }) => {
					checked = null;
					lost = null;
					if (action.search === '?/order') {
						// A hidden checkbox counts as unticked.
						const found = orderProblems({ ...values, save: values.save && offerSave });
						if (Object.keys(found).length) {
							checked = found;
							cancel();
							void tick().then(focusProblem);
							return;
						}
					}
					formData.set('seen', seen);
					return async ({ result, update }) => {
						// No answer, or a failing server: an update would replace the page and what
						// is typed. The key stays, so pressing again cannot order twice.
						if (result.type === 'error') {
							lost = action.search === '?/remove' ? 'remove' : 'order';
						} else await update({ reset: false });
						await tick();
						focusProblem();
					};
				})}
			>
				<!-- The first button of a form is the one that Enter presses. -->
				<button type="submit" hidden tabindex="-1">{m.checkout_order()}</button>
				<input type="hidden" name="key" value={key} />
				<input type="hidden" name="seen" value={seen} />

				{#if lost}
					<div
						role="alert"
						tabindex="-1"
						data-problem
						class="rounded-control border border-danger p-4 font-medium text-danger"
					>
						{lost === 'order' ? m.checkout_no_answer() : m.checkout_no_answer_remove()}
					</div>
				{/if}

				{#if unavailable.length}
					<div role="alert" tabindex="-1" data-problem class="card border-danger p-4 text-danger">
						<p class="font-medium">{m.checkout_unavailable()}</p>
						<ul class="mt-2 space-y-2">
							{#each unavailable as line (line.productId)}
								<li class="flex flex-wrap items-center justify-between gap-2">
									<span class="min-w-0 font-semibold wrap-anywhere" lang={storeLang}>
										{line.name}
									</span>
									<Button
										type="submit"
										variant="secondary"
										name="remove"
										value={line.productId}
										formaction="?/remove"
										aria-label={m.cart_remove({ name: line.name })}
									>
										{m.code_remove()}
									</Button>
								</li>
							{/each}
						</ul>
					</div>
				{/if}

				{#if message}
					<!-- svelte-ignore a11y_autofocus (the answer to a form starts at its problem) -->
					<div
						role="alert"
						tabindex="-1"
						data-problem
						autofocus={!!form}
						class="rounded-control border border-danger p-4 font-medium text-danger"
					>
						<p>{message}</p>
						{#if changes.length}
							<ul class="mt-2 list-disc pl-5 wrap-anywhere">
								{#each changes as change, index (index)}
									<li>{changeText(change)}</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/if}

				<section class="card p-5 sm:p-6" aria-labelledby="address-title">
					<h2 id="address-title" class="mb-4 text-xl font-bold">{m.checkout_address()}</h2>
					{#if page.addresses.length}
						<div class="mb-4 flex flex-wrap items-end gap-3">
							<div class="min-w-0 flex-1">
								<label for="saved" class="label">{m.checkout_saved()}</label>
								<select
									id="saved"
									name="saved"
									class="field"
									bind:value={values.saved}
									onchange={choose}
								>
									{#each page.addresses as address (address.id)}
										<option value={address.id}>{address.label}: {address.street}</option>
									{/each}
								</select>
							</div>
							{#if !interactive}
								<Button type="submit" variant="secondary" formaction="?/address">
									{m.checkout_saved_use()}
								</Button>
							{/if}
						</div>
					{/if}
					<div class="grid gap-4 sm:grid-cols-2">
						<Field
							label={m.street()}
							name="street"
							class="sm:col-span-2"
							autocomplete="address-line1"
							required
							maxlength={maxLengths.street}
							bind:value={values.street}
							error={fieldError(problems, 'street')}
						/>
						<Field
							label={m.address_details()}
							name="details"
							class="sm:col-span-2"
							autocomplete="address-line2"
							maxlength={maxLengths.details}
							bind:value={values.details}
							error={fieldError(problems, 'details')}
						/>
						<div>
							<Field
								label={m.postcode()}
								name="postcode"
								autocomplete="postal-code"
								inputmode="numeric"
								required
								maxlength={maxLengths.postcode}
								bind:value={values.postcode}
								error={fieldError(problems, 'postcode') ?? areaText}
								oninput={ask}
								autofocus={!!form && outside && !message}
							/>
							{#if !interactive}
								<Button type="submit" variant="secondary" class="mt-2" formaction="?/check">
									{m.checkout_check()}
								</Button>
							{/if}
						</div>
						<Field
							label={m.city()}
							name="city"
							autocomplete="address-level2"
							required
							maxlength={maxLengths.city}
							bind:value={values.city}
							error={fieldError(problems, 'city')}
						/>
					</div>
					{#if offerSave}
						<!-- The name shows when the box is ticked, also without JavaScript. -->
						<div class={['group mt-4', isSaved && 'hidden noscript:block']}>
							<label class="flex min-h-11 cursor-pointer items-center gap-3">
								<input
									type="checkbox"
									name="save"
									class="size-5 shrink-0 accent-brand-800"
									bind:checked={values.save}
								/>
								{m.checkout_save_address()}
							</label>
							<div class="mt-2 hidden group-has-[input:checked]:block">
								<Field
									label={m.address_label()}
									name="label"
									hint={m.address_label_hint()}
									autocomplete="off"
									required
									maxlength={maxLengths.label}
									bind:value={values.label}
									error={fieldError(problems, 'label')}
								/>
							</div>
						</div>
					{/if}
					<div role="status" class="sr-only">{areaText}</div>
				</section>

				<section class="card p-5 sm:p-6" aria-labelledby="contact-title">
					<h2 id="contact-title" class="mb-4 text-xl font-bold">{m.checkout_contact()}</h2>
					{#if !page.signedIn}
						<p class="mb-4 text-muted">
							{m.checkout_guest()}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- only a query is added -->
							<a href={`${resolve('/(shop)/login')}?next=/checkout`} class="link">{m.sign_in()}</a>
						</p>
					{/if}
					<div class="grid gap-4 sm:grid-cols-2">
						{#each contact as field (field.name)}
							<Field
								label={field.label}
								name={field.name}
								type={field.type}
								class={field.wide ? 'sm:col-span-2' : ''}
								autocomplete={field.autocomplete}
								required
								hint={field.hint}
								bind:value={values[field.name]}
								error={field.error}
							/>
						{/each}
						<div class="sm:col-span-2">
							<label for="note" class="label">{m.checkout_note()}</label>
							<textarea
								id="note"
								name="note"
								rows="3"
								class="field py-2.5"
								maxlength={maxLengths.note}
								aria-invalid={problems.note ? 'true' : undefined}
								aria-describedby={problems.note ? 'note-error' : undefined}
								bind:value={values.note}></textarea>
							{#if problems.note}
								<p id="note-error" class="error">{fieldError(problems, 'note')}</p>
							{/if}
						</div>
					</div>
				</section>

				{#if shop.deliveryText}
					<section class="card p-5 sm:p-6" aria-labelledby="delivery-title">
						<h2 id="delivery-title" class="mb-2 text-xl font-bold">{m.checkout_delivery()}</h2>
						<p class="wrap-anywhere" lang={storeLang}>{shop.deliveryText}</p>
					</section>
				{/if}
				<section class="card p-5 sm:p-6" aria-labelledby="pay-title">
					<h2 id="pay-title" class="mb-2 text-xl font-bold">{m.checkout_payment()}</h2>
					<p>{m.checkout_payment_line()}</p>
				</section>
			</form>

			<section class="card min-w-0 p-5 sm:p-6" aria-labelledby="summary-title">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<h2 id="summary-title" class="text-xl font-bold">{m.checkout_summary()}</h2>
					<a href={resolve('/(shop)/cart')} class="link inline-flex min-h-11 items-center">
						{m.checkout_edit_cart()}
					</a>
				</div>
				<ul class="divide-y divide-line">
					{#each lines as line (line.productId)}
						<li class="flex justify-between gap-3 py-2">
							<span class="min-w-0 wrap-anywhere">
								{line.quantity} × <span lang={storeLang}>{line.name}</span>
							</span>
							<span class="whitespace-nowrap tabular-nums">{amount(line.lineTotalOre!)}</span>
						</li>
					{/each}
				</ul>
				<dl
					class="grid grid-cols-2 gap-y-1.5 border-t border-line pt-4 tabular-nums [&_dd]:text-right"
				>
					<dt class="text-muted">{m.cart_subtotal()}</dt>
					<dd>{amount(shown.subtotalOre)}</dd>
					{#if shown.discountOre}
						<dt class="text-muted">{m.cart_discount()}</dt>
						<dd class="font-semibold text-offer-800">−{amount(shown.discountOre)}</dd>
					{/if}
					<dt class="text-muted">{m.cart_delivery()}</dt>
					<dd>{shown.deliveryOre ? amount(shown.deliveryOre) : m.cart_free()}</dd>
					<dt class="pt-1 text-lg font-bold">{m.cart_total()}</dt>
					<dd class="pt-1 text-lg font-bold">{amount(shown.totalOre)}</dd>
				</dl>
				{#if promoText}
					<p class="mt-3 text-sm font-semibold text-danger">{shown.promo!.code}: {promoText}</p>
				{/if}
				<Button
					type="submit"
					form="checkout-form"
					class="mt-5 w-full"
					disabled={!lost && (outside || unavailable.length > 0 || !shown.lines.length)}
				>
					{m.checkout_order()}
				</Button>
				<p class="mt-3 text-center text-sm font-medium">
					{m.checkout_you_pay({ total: amount(shown.totalOre) })}
				</p>
				{#if has('terms') || has('privacy')}
					<p class="mt-2 text-center text-sm text-muted">
						{m.checkout_accept()}
						{#if has('terms')}
							<a href={resolve('/(shop)/[page=contentPage]', { page: 'terms' })} class="link">
								{m.checkout_terms()}
							</a>
						{/if}
						{#if has('terms') && has('privacy')}{m.checkout_and()}{/if}
						{#if has('privacy')}
							<a href={resolve('/(shop)/[page=contentPage]', { page: 'privacy' })} class="link">
								{m.checkout_privacy()}
							</a>
						{/if}
					</p>
				{/if}
			</section>
		</div>
	{/if}
</div>
