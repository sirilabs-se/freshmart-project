<!-- The start page's block about the store's first-order code. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import type { Offer } from '../types.ts';

	let { offer }: { offer: Offer } = $props();

	// The code is set apart wherever the language puts it in the sentence.
	const around = $derived(m.first_order_text({ code: '\n' }).split('\n'));
</script>

<section
	aria-labelledby="first-order"
	class="grid items-center gap-6 rounded-card bg-offer-100 p-6 sm:p-10 md:grid-cols-[1fr_auto]"
>
	<div class="min-w-0">
		<h2 id="first-order" class="text-2xl font-bold tracking-tight sm:text-3xl">
			{m.first_order_title({ percent: offer.percent })}
		</h2>
		<p class="mt-2 max-w-prose">
			{around[0]}<strong class="rounded-md bg-white px-2 py-1 wrap-anywhere">
				{offer.code}
			</strong>{around[1]}
		</p>
	</div>
	<a href={resolve('/(shop)/register')} class="btn btn-primary">{m.create_account()}</a>
</section>
