<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Button from '#lib/ui/Button.svelte';
	import type { Shop } from '../types.ts';
	import Logo from './Logo.svelte';

	type Props = { shop: Shop; authPage: NonNullable<App.PageData['authPage']>; signedIn: boolean };

	let { shop, authPage, signedIn }: Props = $props();

	/** Less room at the sides on a phone. */
	const narrow = 'px-3 sm:px-5';

	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);
</script>

<a href="#main" class="skip-link">{m.skip_to_content()}</a>
<header data-page-header class="border-b border-line bg-white">
	<!-- One row: a long name wraps inside the logo, so the button stays beside it. -->
	<div class="shell flex items-center justify-between gap-3 py-3">
		<Logo logo={shop.logo} name={shop.name} tagline={shop.tagline} taglineLang={storeLang} />
		<div class="flex shrink-0 items-center gap-2">
			{#if shop.pages.includes('contact')}
				<a
					href={resolve('/(shop)/[page=contentPage]', { page: 'contact' })}
					class="hidden min-h-11 items-center px-3 text-sm text-muted transition-colors hover:text-brand-800 sm:flex"
				>
					{m.contact()}
				</a>
			{/if}
			{#if signedIn && (authPage === 'forgot-password' || authPage === 'reset-password')}
				<Button href={resolve('/(shop)/account/profile')} class={narrow}>{m.profile()}</Button>
			{:else if authPage === 'sign-in'}
				<Button href={resolve('/(shop)/register')} class={narrow}>{m.create_account()}</Button>
			{:else if authPage !== 'verify-email'}
				<Button href={resolve('/(shop)/login')} class={narrow}>{m.sign_in()}</Button>
			{/if}
		</div>
	</div>
</header>
