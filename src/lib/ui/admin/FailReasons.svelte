<!-- Why an order could not be delivered. -->
<script lang="ts">
	import { deliveryFailReasons } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		number: string;
		reason: string;
		missing: boolean;
		disabled?: boolean;
	};

	let { number, reason = $bindable(), missing, disabled = false }: Props = $props();
</script>

<fieldset {disabled} aria-describedby={missing ? 'reason-error' : undefined} class="min-w-0">
	<legend class="mb-3 wrap-anywhere text-muted">{m.admin_cancel_text({ number })}</legend>
	<div class="grid gap-2">
		{#each deliveryFailReasons as each (each)}
			<label class="choice">
				<input type="radio" name="reason" value={each} required bind:group={reason} />
				{m[`admin_reason_${each}`]()}
			</label>
		{/each}
	</div>
</fieldset>
{#if missing}<p id="reason-error" class="error">{m.admin_choose_reason()}</p>{/if}
