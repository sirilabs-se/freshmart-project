<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from '#lib/ui/Icon.svelte';
	import { accountLinks } from './account-links.ts';
	import type { Account } from '../types.ts';

	let { account }: { account: Account | null } = $props();

	let menu = $state<HTMLDivElement>();
	// A link in the menu changes the page without loading it, so the menu would stay open. It also
	// runs when the page starts, when someone may already have opened the menu.
	afterNavigate(({ type }) => {
		if (type !== 'enter') menu?.hidePopover();
	});

	// Back to this page afterwards. The server only follows a path on this site.
	const signIn = $derived(
		page.url.pathname === '/'
			? resolve('/(shop)/login')
			: `${resolve('/(shop)/login')}?next=${encodeURIComponent(page.url.pathname + page.url.search)}`
	);
	const button =
		'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control px-2 text-brand-800 transition-colors hover:bg-brand-50 sm:px-3';
</script>

{#if account}
	<!-- A popover: it opens and closes without JavaScript too. -->
	<button type="button" popovertarget="account" class={button}>
		<Icon name="user" class="size-6 shrink-0" />
		<span class="sr-only sm:not-sr-only sm:font-semibold">{m.account_menu()}</span>
		<Icon name="down" class="hidden size-4 lg:block" />
	</button>
	<div
		bind:this={menu}
		id="account"
		popover
		class="account-menu inset-auto m-0 w-64 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-white p-2 text-ink shadow-float open:animate-enter"
	>
		<p class="border-b border-line px-3 pt-2 pb-3 text-sm wrap-anywhere text-muted">
			{account.name ?? account.email}
		</p>
		<ul class="pt-2">
			{#each accountLinks() as link (link.href)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() -->
					<a
						href={link.href}
						class="flex min-h-11 items-center rounded-control px-3 transition-colors hover:bg-brand-50"
						aria-current={page.route.id?.startsWith(link.route) ? 'page' : undefined}
					>
						{link.label}
					</a>
				</li>
			{/each}
			{#if account.admin}
				<li>
					<a
						href={resolve('/admin')}
						class="flex min-h-11 items-center rounded-control px-3 transition-colors hover:bg-brand-50"
					>
						{m.admin_link()}
					</a>
				</li>
			{/if}
		</ul>
		<form method="POST" action={resolve('/(shop)/logout')}>
			<button
				type="submit"
				class="flex min-h-11 w-full items-center rounded-control px-3 text-left font-semibold text-brand-800 transition-colors hover:bg-brand-50"
			>
				{m.sign_out()}
			</button>
		</form>
	</div>
{:else}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() above -->
	<a href={signIn} class={button}>
		<Icon name="user" class="size-6 shrink-0" />
		<span class="sr-only font-semibold sm:not-sr-only">{m.sign_in()}</span>
	</a>
{/if}
