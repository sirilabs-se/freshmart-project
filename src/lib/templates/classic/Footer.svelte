<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';
	import type { Shop } from '../types.ts';
	import { freeDelivery } from './free-delivery.ts';
	import Logo from './Logo.svelte';

	let { shop }: { shop: Shop } = $props();

	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);
	const delivery = $derived(freeDelivery(shop.freeDeliveryFromOre, getLocale(), formatAmount));
	const social = $derived(
		[
			{ icon: 'facebook' as const, network: 'Facebook', url: shop.facebookUrl },
			{ icon: 'twitter' as const, network: 'X', url: shop.xUrl },
			{ icon: 'instagram' as const, network: 'Instagram', url: shop.instagramUrl }
		].filter((link) => link.url)
	);
	const hasContact = $derived(shop.contactEmail || shop.contactPhone || shop.contactAddress);
	const languages = $derived([
		{ locale: 'sv', name: m.language_sv() },
		{ locale: 'en', name: m.language_en() }
	]);
	const contactLink =
		'flex min-h-11 items-center wrap-anywhere underline-offset-4 hover:text-white hover:underline sm:min-h-9';
</script>

<footer class="mt-10 bg-brand-900 text-brand-100 [&_:focus-visible]:outline-white">
	<div class="shell grid grid-cols-1 pt-6 pb-3 sm:grid-cols-[2fr_1fr] sm:gap-x-6 sm:pt-8">
		<div class="min-w-0 pb-4">
			<Logo name={shop.name} tagline={shop.tagline} taglineLang={storeLang} onDark />
			{#if shop.deliveryText || delivery || shop.openingHours}
				<div class="mt-3 max-w-sm space-y-1 text-sm wrap-anywhere">
					{#if shop.deliveryText}<p lang={storeLang}>{shop.deliveryText}</p>{/if}
					{#if delivery}<p>{delivery}</p>{/if}
					{#if shop.openingHours}
						<p>{m.opening_hours()}: <span lang={storeLang}>{shop.openingHours}</span></p>
					{/if}
				</div>
			{/if}
			{#if social.length}
				<ul class="mt-1 -ml-2.5 flex gap-1">
					{#each social as link (link.network)}
						<li>
							<!-- Another site, so there is nothing to resolve. -->
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a
								href={link.url}
								rel="noopener"
								aria-label={m.social_link({ store: shop.name, network: link.network })}
								class="grid size-11 place-items-center rounded-control transition-colors hover:bg-brand-800 hover:text-white"
							>
								<Icon name={link.icon} class="size-5" />
							</a>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		{#if hasContact}
			<div class="min-w-0 border-t border-brand-700 pt-3 pb-3 text-sm sm:border-0 sm:pt-0">
				<h2 class="text-base font-bold text-white">{m.contact()}</h2>
				<ul class="pt-1">
					{#if shop.contactEmail}
						<li>
							<a href="mailto:{shop.contactEmail}" class={contactLink}>{shop.contactEmail}</a>
						</li>
					{/if}
					{#if shop.contactPhone}
						<li><a href="tel:{shop.contactPhone}" class={contactLink}>{shop.contactPhone}</a></li>
					{/if}
					{#if shop.contactAddress}
						<li class="py-1.5 wrap-anywhere">{shop.contactAddress}</li>
					{/if}
				</ul>
			</div>
		{/if}
		<!-- A plain form, so it works without JavaScript. The page reloads in the chosen language. -->
		<form
			method="POST"
			action={resolve('/(shop)/language')}
			class="border-t border-brand-700 py-2 sm:col-span-2"
		>
			<input type="hidden" name="back" value={page.url.pathname + page.url.search} />
			<fieldset class="flex flex-wrap items-center gap-2 text-sm">
				<legend class="sr-only">{m.language()}</legend>
				{#each languages as language (language.locale)}
					<button
						type="submit"
						name="locale"
						value={language.locale}
						lang={language.locale}
						aria-current={getLocale() === language.locale ? 'true' : undefined}
						class="min-h-11 rounded-control px-3 underline-offset-4 hover:bg-brand-800 hover:text-white aria-[current=true]:font-bold aria-[current=true]:text-white aria-[current=true]:underline"
					>
						{language.name}
					</button>
				{/each}
			</fieldset>
		</form>
		<div
			class="flex flex-col gap-x-6 border-t border-brand-700 py-3 text-sm sm:col-span-2 sm:flex-row sm:flex-wrap sm:justify-between"
		>
			<p class="wrap-anywhere">
				{m.copyright({ year: String(shop.year), name: shop.legalName ?? shop.name })}
			</p>
			{#if shop.orgNumber}<p class="min-w-0 wrap-anywhere">
					{m.org_number({ number: shop.orgNumber })}
				</p>{/if}
		</div>
	</div>
</footer>
