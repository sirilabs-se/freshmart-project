<!-- What "Order again" added, and what it left out. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import type { Again } from '../types.ts';
	import { againAdded } from './again-text.ts';

	let { result }: { result: Again } = $props();
</script>

<div class="w-full rounded-control bg-brand-50 p-4 font-medium wrap-anywhere">
	<p>{againAdded(result)}</p>
	{#if result.missing.length}
		<p>{m.again_missing({ names: result.missing.join(', ') })}</p>
	{/if}
	{#if result.limited}<p>{m.again_limit()}</p>{/if}
	{#if page.route.id !== '/(shop)/cart'}
		<a href={resolve('/(shop)/cart')} class="link inline-flex min-h-11 items-center">
			{m.again_see_cart()}
		</a>
	{/if}
</div>
