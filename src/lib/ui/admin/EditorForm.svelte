<script lang="ts">
	// An admin form that loses nothing typed: not when it cannot be sent, not when the sign-in has
	// expired, and not by leaving the page without saying.
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { leave } from './leave.ts';

	type Props = {
		/** There are changes that are not saved. */
		dirty: boolean;
		/** It sends a file. */
		multipart?: boolean;
		action?: string;
		/** It takes away what the page shows, so what is typed about it goes without asking. */
		discards?: boolean;
		class?: string;
		children: Snippet<[busy: boolean]>;
	};

	let {
		dirty,
		multipart = false,
		action = '?/save',
		discards = false,
		class: className = 'mt-4 grid max-w-3xl gap-4',
		children
	}: Props = $props();

	let busy = $state(false);
	let trouble = $state<'offline' | 'signed-out' | null>(null);
	let leaving = false;
	beforeNavigate(({ type, cancel }) => {
		if (leaving || leave.deleted || !dirty) return;
		// Leaving the site: the browser asks in its own words.
		if (type === 'leave' || !confirm(m.admin_product_leave())) cancel();
	});

	const send: SubmitFunction = ({ formElement, cancel }) => {
		if (busy) return cancel();
		busy = true;
		trouble = null;
		const held = document.activeElement as HTMLElement | null;
		// The answer builds the form anew, so what is typed now would be lost.
		formElement.inert = true;
		const release = async () => {
			formElement.inert = false;
			// "Save" is disabled until the page shows that `busy` is over.
			await tick();
			if (held && formElement.contains(held)) held.focus();
		};
		return async ({ result, update }) => {
			busy = false;
			// What was typed stays on the page when nothing could be sent, or nobody is signed in.
			if (result.type === 'error') {
				trouble = 'offline';
				await release();
			} else if (result.type === 'redirect' && result.location.startsWith('/login')) {
				trouble = 'signed-out';
				await release();
			} else {
				// Also a refused save changes the address, when the last one left ?saved in it.
				leaving = true;
				leave.deleted = discards;
				await update({ reset: false });
				leaving = false;
				leave.deleted = false;
				await release();
				if (result.type !== 'redirect') return;
				await tick();
				document.querySelector<HTMLElement>('[data-saved]')?.focus();
			}
		};
	};
</script>

<form
	method="POST"
	{action}
	enctype={multipart ? 'multipart/form-data' : undefined}
	novalidate
	class={className}
	{@attach enhance(send)}
>
	{#if trouble}
		<div role="alert" class="card order-last grid justify-items-start gap-2 p-4">
			{#if trouble === 'offline'}
				<p>{m.admin_product_offline()}</p>
			{:else}
				<p>{m.admin_product_signed_out()}</p>
				<a href={resolve('/(shop)/login')} target="_blank" class="link">
					{m.admin_product_sign_in()}
				</a>
			{/if}
		</div>
	{/if}
	{@render children(busy)}
</form>
