<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import type { Shop } from '../types.ts';

	let { shop }: { shop: Shop } = $props();
</script>

<svelte:head>
	<title>{m.not_found_title()} | {shop.name}</title>
</svelte:head>

<div class="shell grid justify-items-center py-16 text-center lg:py-24">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">{m.not_found_title()}</h1>
	<p class="mt-3 max-w-prose text-muted">{m.not_found_text()}</p>
	<div class="mt-8 flex flex-wrap justify-center gap-3">
		<a href={resolve('/(shop)')} class="btn btn-primary">{m.go_home()}</a>
		<a href={resolve('/(shop)/c/[category]', { category: 'deals' })} class="btn btn-secondary">
			{m.weekly_deals()}
		</a>
	</div>
</div>
