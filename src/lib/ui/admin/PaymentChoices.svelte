<!-- Card or cash, with what each takes. Nothing is chosen from the start. -->
<script lang="ts">
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { paymentMethods } from '#lib/domain/order.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';

	type Props = { totalOre: number; cashOre: number; method: string; disabled?: boolean };

	let { totalOre, cashOre, method = $bindable(), disabled = false }: Props = $props();

	const amounts = $derived({ card: totalOre, cash: cashOre });
</script>

<fieldset {disabled} class="grid min-w-0 gap-3">
	<legend class="sr-only">{m.admin_payment_method()}</legend>
	{#each paymentMethods as each (each)}
		<label class="choice min-h-16 text-lg font-semibold">
			<input type="radio" name="method" value={each} required bind:group={method} />
			<Icon name={each} class="size-6 shrink-0 text-muted" />
			<span class="min-w-0 wrap-anywhere">
				{m[`admin_pay_${each}`]({ amount: formatAmount(amounts[each], getLocale()) })}
			</span>
		</label>
	{/each}
</fieldset>
<p class="mt-2 text-sm text-muted">{m.admin_cash_rounded()}</p>
