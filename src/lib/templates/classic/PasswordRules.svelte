<!-- How strong a new password is, and which rules it still misses. Needs JavaScript; without it
     the rules are written out below the field. -->
<script lang="ts">
	import { passwordRules, passwordStrength, type PasswordRule } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from '#lib/ui/Icon.svelte';

	let { value }: { value: string } = $props();

	const labels: Record<PasswordRule, () => string> = {
		length: m.rule_length,
		uppercase: m.rule_uppercase,
		number: m.rule_number,
		special: m.rule_special
	};
	const met = $derived(passwordStrength(value));
</script>

<div class="mt-2 text-sm">
	<p class="text-muted">{m.password_strength({ met })}</p>
	<div class="mt-1 grid grid-cols-4 gap-1" aria-hidden="true">
		{#each passwordRules as rule, index (rule.id)}
			<span class="h-1 rounded-full {index < met ? 'bg-brand-600' : 'bg-line'}"></span>
		{/each}
	</div>
	<p class="mt-2 font-semibold">{m.password_needs()}</p>
	<ul class="mt-1 space-y-0.5">
		{#each passwordRules as rule (rule.id)}
			{const ok = $derived(rule.test(value))}
			<li class="flex items-center gap-2 {ok ? 'text-brand-800' : 'text-muted'}">
				<Icon name={ok ? 'check' : 'minus'} class="size-4 shrink-0" />
				{labels[rule.id]()}
				<span class="sr-only">: {ok ? m.rule_met() : m.rule_not_met()}</span>
			</li>
		{/each}
	</ul>
</div>
