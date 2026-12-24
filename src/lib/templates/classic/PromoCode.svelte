<!-- The cart's promo code: the field to add one, and the one that is there. Without JavaScript the
     forms are sent and the page comes back with a note of what happened. -->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import { getToasts } from '#lib/ui/toast.svelte.ts';
	import type { CartOutcome, CodeNote } from '../types.ts';
	import { cartMade, cartText } from './cart-text.ts';

	let { note }: { note: CodeNote | null } = $props();

	const cart = getCart();
	const toasts = getToasts();
	const promo = $derived(cart.view.promo);

	const before = untrack(() => note);
	const made = !!before && cartMade(before.outcome);
	/** Why the last try was refused. */
	let refused = $state<CartOutcome | null>(before && !made ? before.outcome : null);
	let typed = $state(before && !made ? before.typed : '');
	/** What was done, to be read out. */
	let said = $state(before && made ? cartText(before.outcome) : '');

	let field = $state<HTMLInputElement>();
	let remover = $state<HTMLButtonElement>();

	const action = resolve('/(shop)/cart/data');
	const back = $derived(page.url.pathname + page.url.search);
	const signIn = `${resolve('/(shop)/login')}?next=${resolve('/(shop)/cart')}`;

	async function send(event: SubmitEvent, change: 'code' | 'uncode') {
		event.preventDefault();
		said = '';
		refused = null;
		const outcome = (await cart.change(change, '', change === 'code' ? typed : ''))?.outcome;
		if (!outcome) {
			toasts.show(m.cart_failed(), 'problem');
			return;
		}
		if (cartMade(outcome)) {
			said = cartText(outcome);
			typed = '';
		} else refused = outcome;
		await tick();
		if (outcome === 'code-added') remover?.focus();
		else field?.focus();
	}
</script>

{#snippet reason(outcome: CartOutcome)}
	{cartText(outcome)}
	{#if outcome === 'code-sign-in'}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() -->
		<a href={signIn} class="link">{m.code_sign_in_link()}</a>
	{/if}
{/snippet}

<div class="mt-5 space-y-4 border-t border-line pt-5">
	<p role="status" class="sr-only">{said}</p>

	{#if promo}
		<div class="rounded-control bg-offer-100 py-1 pr-2 pl-4 text-sm">
			<div class="flex items-center justify-between gap-3">
				<span id="code-applied" class="min-w-0 font-semibold wrap-anywhere text-offer-800">
					{m.code_applied({
						code: promo.code,
						label: promo.firstOrderOnly
							? m.code_percent_first({ percent: promo.percent })
							: m.code_percent({ percent: promo.percent })
					})}
				</span>
				<form method="POST" {action} onsubmit={(event) => send(event, 'uncode')}>
					<input type="hidden" name="change" value="uncode" />
					<input type="hidden" name="back" value={back} />
					<!-- svelte-ignore a11y_autofocus (where the focus was before the page came back) -->
					<button
						bind:this={remover}
						type="submit"
						class="min-h-11 px-2 font-semibold underline underline-offset-4"
						aria-label={m.code_remove_label()}
						aria-describedby="code-applied"
						autofocus={before?.outcome === 'code-added'}
					>
						{m.code_remove()}
					</button>
				</form>
			</div>
			{#if promo.problem}
				<p class="pr-2 pb-2 font-semibold text-danger">
					{m.code_no_discount()}
					{@render reason(`code-${promo.problem}`)}
				</p>
			{/if}
		</div>
	{/if}

	<!-- A code that no longer works can be replaced without removing it first. -->
	{#if !promo || promo.problem}
		<form method="POST" {action} novalidate onsubmit={(event) => send(event, 'code')}>
			<input type="hidden" name="change" value="code" />
			<input type="hidden" name="back" value={back} />
			<label for="promo-code" class="label">{m.code_label()}</label>
			<div class="flex gap-2">
				<!-- svelte-ignore a11y_autofocus (where the focus was before the page came back) -->
				<input
					bind:this={field}
					bind:value={typed}
					id="promo-code"
					name="code"
					type="text"
					autocomplete="off"
					autocapitalize="characters"
					spellcheck="false"
					aria-invalid={refused ? 'true' : undefined}
					aria-describedby={refused ? 'promo-code-error' : undefined}
					autofocus={!!before && before.outcome !== 'code-added'}
					class="field min-w-0"
				/>
				<Button type="submit" variant="secondary">{m.code_apply()}</Button>
			</div>
			{#if refused}
				<p id="promo-code-error" class="error">{@render reason(refused)}</p>
			{/if}
		</form>
	{/if}
</div>
