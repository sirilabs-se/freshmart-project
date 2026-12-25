<!-- What saving lower quantities would do, asked before it is done. -->
<script lang="ts">
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { Review } from './review.ts';

	let { review }: { review: Review } = $props();

	const amount = (ore: number) => formatAmount(ore, getLocale());
</script>

<ul class="list-inside list-disc space-y-1 wrap-anywhere">
	{#each review.changes as { name, from, to }, index (index)}
		<li>{to ? m.admin_change_reduced({ name, from, to }) : m.admin_change_missing({ name })}</li>
	{/each}
</ul>
<dl class="mt-4 grid gap-1 rounded-control bg-tile p-3">
	<div class="flex justify-between gap-4">
		<dt>{m.admin_old_total()}</dt>
		<dd class="tabular-nums line-through">{amount(review.oldTotalOre)}</dd>
	</div>
	<div class="flex justify-between gap-4 text-lg font-bold">
		<dt>{m.admin_new_total()}</dt>
		<dd class="tabular-nums">{amount(review.newTotalOre)}</dd>
	</div>
</dl>
<p class="mt-3 text-sm text-muted">{m.admin_confirm_text()}</p>
