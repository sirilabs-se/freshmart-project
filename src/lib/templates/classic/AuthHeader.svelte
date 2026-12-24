<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import type { Shop } from '../types.ts';
	import Logo from './Logo.svelte';

	type Props = { shop: Shop; authPage: NonNullable<App.PageData['authPage']>; signedIn: boolean };

	let { shop, authPage, signedIn }: Props = $props();

	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);
</script>

<a href="#main" class="skip-link">{m.skip_to_content()}</a>
<header data-page-header class="border-b border-line bg-white">
	<div class="shell flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
		<Logo name={shop.name} tagline={shop.tagline} taglineLang={storeLang} />
		<div class="flex flex-wrap items-center gap-2">
			{#if shop.pages.includes('contact')}
				<a
					href={resolve('/(shop)/[page=contentPage]', { page: 'contact' })}
					class="flex min-h-11 items-center px-3 text-sm text-muted transition-colors hover:text-brand-800"
				>
					{m.contact()}
				</a>
			{/if}
			{#if signedIn && (authPage === 'forgot-password' || authPage === 'reset-password')}
				<Button href={resolve('/(shop)/account/profile')}>{m.back_to_profile()}</Button>
			{:else if authPage === 'sign-in'}
				<Button href={resolve('/(shop)/register')}>{m.create_account()}</Button>
			{:else if authPage === 'register'}
				<Button href={resolve('/(shop)/login')}>{m.sign_in()}</Button>
			{:else if authPage !== 'verify-email'}
				<Button href={resolve('/(shop)/login')}>{m.back_to_sign_in()}</Button>
			{/if}
		</div>
	</div>
</header>
