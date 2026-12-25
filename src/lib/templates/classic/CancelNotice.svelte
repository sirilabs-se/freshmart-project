<!-- What became of a cancel. It takes the focus, so that a screen reader is at the message. -->
<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { CancelResult, Shop } from '../types.ts';
	import StoreContact from './StoreContact.svelte';

	let { shop, result }: { shop: Shop; result: CancelResult } = $props();

	// With `autofocus`, the page that comes back without JavaScript starts here. With it, this comes
	// after the dialog has closed and given the focus back.
	function focus(element: HTMLElement) {
		void result;
		const timer = setTimeout(() => element.focus());
		return () => clearTimeout(timer);
	}
	const fine = $derived(result.outcome === 'cancelled' || result.outcome === 'already');
</script>

<!-- svelte-ignore a11y_autofocus -->
<div
	{@attach focus}
	tabindex="-1"
	autofocus
	role={fine ? 'status' : 'alert'}
	class="card p-4 font-medium {fine ? '' : 'border-danger text-danger'}"
>
	<p class="wrap-anywhere">
		{fine
			? m.cancel_done({ number: result.number })
			: result.outcome === 'too-late'
				? m.cancel_packed()
				: m.cancel_no_answer()}
	</p>
	{#if result.outcome === 'too-late'}
		<StoreContact {shop} />
	{/if}
</div>
