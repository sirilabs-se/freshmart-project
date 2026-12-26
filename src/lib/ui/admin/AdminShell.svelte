<script lang="ts">
	// The admin's layout: a menu on the left, narrow on tablets and a bar at the bottom on phones.
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { navigating, page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from '#lib/ui/Icon.svelte';
	import { seedlingPath } from '#lib/ui/seedling.ts';
	import AccountMenu from './AccountMenu.svelte';
	import NoAccess from './NoAccess.svelte';

	type Props = {
		storeName: string;
		/** Null: the account may not use the admin. */
		person: { name: string; owner: boolean } | null;
		children: Snippet;
	};

	let { storeName, person, children }: Props = $props();

	// Room for six: the owner's pages come with milestone 6.
	const links = $derived([
		{
			route: '/admin/orders',
			href: resolve('/admin/orders'),
			icon: 'inbox' as const,
			label: m.admin_nav_orders()
		},
		{
			route: '/admin/deliveries',
			href: resolve('/admin/deliveries'),
			icon: 'truck' as const,
			label: m.admin_nav_deliveries()
		},
		{
			route: '/admin/products',
			href: resolve('/admin/products'),
			icon: 'box' as const,
			label: m.admin_nav_products()
		},
		...(person?.owner
			? [
					{
						route: '/admin/categories',
						href: resolve('/admin/categories'),
						icon: 'menu' as const,
						label: m.admin_nav_categories()
					},
					{
						route: '/admin/promo-codes',
						href: resolve('/admin/promo-codes'),
						icon: 'note' as const,
						label: m.admin_nav_promo_codes()
					},
					{
						route: '/admin/settings',
						href: resolve('/admin/settings'),
						icon: 'settings' as const,
						label: m.admin_nav_settings()
					}
				]
			: [])
	]);
	/** Another admin page is being read. A change within a page keeps what it shows. */
	const loading = $derived(
		navigating.to?.route.id?.startsWith('/admin') && navigating.to.route.id !== page.route.id
	);
	const current = (route: string) => (page.route.id?.startsWith(route) ? 'page' : undefined);
</script>

{#snippet brand(className: string)}
	<a
		href={resolve('/admin')}
		class="min-h-11 min-w-0 items-center gap-3 rounded-control {className}"
	>
		<span class="grid size-10 shrink-0 place-items-center rounded-control bg-brand-800 text-white">
			<svg viewBox="0 0 512 512" class="size-5" aria-hidden="true" focusable="false">
				<path fill="currentColor" d={seedlingPath} />
			</svg>
		</span>
		<span class="min-w-0 leading-tight">
			<span class="block font-bold wrap-anywhere text-brand-800">{storeName}</span>
			<span class="block text-xs text-muted">{m.admin()}</span>
		</span>
	</a>
{/snippet}

<a href="#main" class="skip-link">{m.skip_to_content()}</a>
<div
	class="min-h-dvh bg-tile {person
		? 'md:grid md:grid-cols-[6.5rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)]'
		: ''}"
>
	{#if person}
		<nav
			aria-label={m.admin_menu()}
			class="sticky top-0 hidden h-dvh flex-col gap-1 overflow-y-auto border-r border-line bg-white p-2 md:flex lg:p-4"
		>
			{@render brand('mb-4 hidden lg:flex')}
			{#each links as link (link.route)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() -->
				<a
					href={link.href}
					aria-current={current(link.route)}
					class="flex min-h-14 flex-col items-center justify-center gap-1 rounded-control px-1 py-2 text-center text-xs font-semibold break-words hyphens-auto text-muted transition-colors hover:bg-tile hover:text-ink aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-800 lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-left lg:text-base"
				>
					<Icon name={link.icon} class="size-6 shrink-0" />
					<span class="max-w-full min-w-0">{link.label}</span>
				</a>
			{/each}
		</nav>
	{/if}
	<div class="flex min-w-0 flex-col">
		<header
			class="sticky top-0 z-20 flex min-h-16 items-center gap-2 border-b border-line bg-white px-4 py-2 lg:px-8"
		>
			{@render brand(person ? 'flex lg:hidden' : 'flex')}
			{#if person}
				<div class="ml-auto shrink-0">
					<AccountMenu
						name={person.name}
						role={person.owner ? m.role_owner() : m.role_staff()}
						{storeName}
					/>
				</div>
			{/if}
		</header>
		<main id="main" tabindex="-1" class="grow px-4 pt-6 pb-28 md:pb-10 lg:px-8">
			{#if person}
				{#if loading}
					<div class="card grid gap-4 p-4" aria-busy="true">
						<p class="sr-only" role="status">{m.admin_loading()}</p>
						{#each [1, 2, 3, 4, 5, 6] as row (row)}
							<span class="h-4 animate-pulse rounded-full bg-line" aria-hidden="true"></span>
						{/each}
					</div>
				{/if}
				<div class={{ hidden: loading }}>{@render children()}</div>
			{:else}
				<NoAccess />
			{/if}
		</main>
	</div>
</div>

{#if person}
	<nav
		aria-label={m.admin_menu()}
		class="fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
	>
		{#each links as link (link.route)}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() -->
			<a
				href={link.href}
				aria-current={current(link.route)}
				class="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-center text-[0.6875rem] leading-tight font-semibold text-muted aria-[current=page]:text-brand-800 aria-[current=page]:shadow-[inset_0_3px_0_var(--color-brand-800)]"
			>
				<Icon name={link.icon} class="size-6 shrink-0" />
				<span class="max-w-full min-w-0 wrap-break-word hyphens-auto">{link.label}</span>
			</a>
		{/each}
	</nav>
{/if}
