<!-- An order's status, with a look of its own (docs/design/assets/orders.js, STATUS_STYLES). A
packed order is still being processed. -->
<script lang="ts">
	import type { OrderStatus } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { status }: { status: OrderStatus } = $props();

	const processing = { text: m.status_processing, look: 'bg-offer-100 text-offer-800' };
	const looks = {
		placed: processing,
		packed: processing,
		out_for_delivery: { text: m.status_out, look: 'bg-brand-800 text-white' },
		delivered: { text: m.status_delivered, look: 'bg-brand-100 text-brand-800' },
		cancelled: { text: m.status_cancelled, look: 'border border-line bg-tile text-muted' }
	};
</script>

<p class="w-fit rounded-full px-3 py-1 text-sm font-semibold {looks[status].look}">
	{looks[status].text()}
</p>
