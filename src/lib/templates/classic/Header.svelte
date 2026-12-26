<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
	import Panel from '#lib/ui/Panel.svelte';
	import type { Account, Shop } from '../types.ts';
	import AccountMenu from './AccountMenu.svelte';
	import CartButton from './CartButton.svelte';
	import DeliveryDialog from './DeliveryDialog.svelte';
	import DeliveryLink from './DeliveryLink.svelte';
	import { freeDelivery } from './free-delivery.ts';
	import Logo from './Logo.svelte';
	import SearchBox from './SearchBox.svelte';

	let { shop, account }: { shop: Shop; account: Account | null } = $props();

	let menuOpen = $state(false);
	afterNavigate(() => {
		menuOpen = false;
	});

	let choosing = $state(false);
	/** From the menu: it closes first, so that the focus ends on the button that opened it. */
	function chooseFromMenu() {
		menuOpen = false;
		setTimeout(() => (choosing = true));
	}

	// The store's own texts keep their language when the page is in the other one.
	const storeLang = $derived(getLocale() === shop.defaultLocale ? undefined : shop.defaultLocale);
	const delivery = $derived(freeDelivery(shop.freeDeliveryFromOre, getLocale(), formatAmount));
	const links = $derived([
		...shop.categories.map(({ slug, name }) => ({ slug, name, lang: storeLang })),
		{ slug: 'organic', name: m.organic(), lang: undefined },
		{ slug: 'deals', name: m.weekly_deals(), lang: undefined }
	]);

	const barLink =
		'relative flex min-h-11 items-center rounded-control px-3 font-medium wrap-anywhere text-brand-100 transition-colors hover:bg-brand-700 hover:text-white aria-[current=page]:text-white after:absolute after:inset-x-3 after:bottom-0 after:h-0.75 after:origin-left after:scale-x-0 after:rounded-full after:bg-offer-400 after:transition-transform after:duration-300 after:ease-soft hover:after:scale-x-100 aria-[current=page]:after:scale-x-100';
	const menuLink =
		'flex min-h-12 items-center rounded-control px-3 text-lg font-semibold wrap-anywhere transition-colors hover:bg-brand-50 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-800';
</script>

{#snippet categories(className: string)}
	{#each links as link (link.slug)}
		{const href = $derived(resolve('/(shop)/c/[category]', { category: link.slug }))}
		<li class="min-w-0">
			<a
				{href}
				class={className}
				lang={link.lang}
				aria-current={page.url.pathname === href ? 'page' : undefined}
			>
				{link.name}
			</a>
		</li>
	{/each}
{/snippet}

{#snippet categoryBar()}
	<nav
		aria-label={m.categories()}
		class="bg-brand-800 [&_:focus-visible]:-outline-offset-4 [&_:focus-visible]:outline-white"
	>
		<ul class="shell flex flex-wrap gap-x-1 *:first:-ml-3">{@render categories(barLink)}</ul>
	</nav>
{/snippet}

<a href="#main" class="skip-link">{m.skip_to_content()}</a>
<header
	data-page-header
	class="sticky z-30 border-b border-line bg-white {delivery || shop.openingHours
		? '-top-9'
		: 'top-0'}"
>
	{#if delivery || shop.openingHours}
		<div data-top-bar class="bg-brand-800 text-white lg:bg-brand-900">
			<div
				class="shell flex min-h-9 flex-wrap items-center justify-between gap-x-4 py-1 text-xs sm:text-sm"
			>
				{#if delivery}
					<p class="flex items-center gap-2">
						<Icon name="truck" class="size-4 shrink-0" />{delivery}
					</p>
				{/if}
				{#if shop.openingHours}
					<p class="ml-auto flex min-w-0 items-center gap-2">
						<Icon name="clock" class="size-4 shrink-0" />
						<span class="min-w-0 wrap-anywhere">
							<span class="sr-only">{m.opening_hours()}: </span>
							<span lang={storeLang}>{shop.openingHours}</span>
						</span>
					</p>
				{/if}
			</div>
		</div>
	{/if}
	<div class="shell flex flex-wrap items-center gap-x-2 py-2.5 lg:flex-nowrap lg:gap-x-6 lg:py-4">
		<!-- Without JavaScript the panel cannot open: the categories are listed below instead. -->
		<IconButton
			icon="menu"
			label={m.open_menu()}
			class="js-only -ml-2.5 lg:hidden!"
			aria-haspopup="dialog"
			onclick={() => (menuOpen = true)}
		/>
		<!-- On wide screens the name stays whole: the search box and the street give way. -->
		<div class="min-w-0 lg:max-w-80 lg:shrink-0">
			<Logo logo={shop.logo} name={shop.name} tagline={shop.tagline} taglineLang={storeLang} />
		</div>
		<!-- In a row of its own on small screens. -->
		<div class="order-last w-full pt-2.5 lg:order-none lg:w-auto lg:min-w-60 lg:grow lg:pt-0">
			<SearchBox {storeLang} />
		</div>
		<div class="ml-auto flex items-center gap-1 lg:min-w-0">
			{#if account}
				<DeliveryLink
					street={account.street}
					open={() => (choosing = true)}
					class="hidden max-w-56 min-w-0 hover:bg-brand-50 lg:flex"
				/>
			{/if}
			<AccountMenu {account} />
			<CartButton {shop} />
		</div>
	</div>
	<noscript>
		<style>
			.js-only {
				display: none;
			}
		</style>
		{#if account}
			<!-- Without JavaScript there is no menu to hold it. -->
			<div class="shell pb-2 lg:hidden">
				<DeliveryLink street={account.street} open={() => {}} class="flex bg-brand-50" />
			</div>
		{/if}
		<div class="lg:hidden">{@render categoryBar()}</div>
	</noscript>
	<div class="hidden lg:block">{@render categoryBar()}</div>
</header>

<Panel bind:open={menuOpen} title={m.menu()} side="left">
	{#if account}
		<DeliveryLink
			street={account.street}
			open={chooseFromMenu}
			class="mb-4 flex min-h-14 bg-brand-50 hover:bg-brand-100"
		/>
	{/if}
	<nav aria-label={m.menu()} class="-m-2">
		<ul>{@render categories(menuLink)}</ul>
	</nav>
</Panel>

{#if account}<DeliveryDialog bind:open={choosing} />{/if}
