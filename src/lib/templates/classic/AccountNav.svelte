<!-- The account pages: their navigation beside them, on wider screens, and above on narrow. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import { accountLinks } from './account-links.ts';

	let { children }: { children: Snippet } = $props();
</script>

<div class="shell grid gap-6 py-6 lg:grid-cols-[14rem_1fr] lg:gap-10 lg:py-8">
	<nav aria-label={m.account_menu()} class="lg:sticky lg:top-36 lg:self-start">
		<ul class="grid grid-cols-2 gap-2 lg:grid-cols-1">
			{#each accountLinks() as link (link.href)}
				<li class="min-w-0 max-lg:last:odd:col-span-2">
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() -->
					<a
						href={link.href}
						aria-current={page.route.id?.startsWith(link.route) ? 'page' : undefined}
						class="flex min-h-11 items-center justify-center rounded-control border border-line bg-white px-4 font-medium wrap-anywhere transition-colors hover:border-brand-800 aria-[current=page]:border-brand-800 aria-[current=page]:bg-brand-800 aria-[current=page]:text-white lg:justify-start"
					>
						{link.label}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
	<div class="min-w-0">{@render children()}</div>
</div>
