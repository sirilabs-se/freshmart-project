<!-- How strong a new password is, and, when open, which rules it still misses. Needs JavaScript;
     without it the rules are written out below the field. -->
<script lang="ts">
	import { passwordRules, passwordStrength, type PasswordRule } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from '#lib/ui/Icon.svelte';

	let { value, open }: { value: string; open: boolean } = $props();

	const labels: Record<PasswordRule, () => string> = {
		length: m.rule_length,
		uppercase: m.rule_uppercase,
		number: m.rule_number,
		special: m.rule_special
	};
	const met = $derived(passwordStrength(value));
	/** By the number of rules that are met: a word, so that colour is not the only sign. */
	const strengths = [
		{ word: m.strength_weak, colour: 'bg-danger' },
		{ word: m.strength_weak, colour: 'bg-danger' },
		{ word: m.strength_fair, colour: 'bg-offer-400' },
		{ word: m.strength_good, colour: 'bg-offer-400' },
		{ word: m.strength_strong, colour: 'bg-brand-600' }
	];
	const strength = $derived(strengths[met]);
</script>

<div class="mt-2 text-sm">
	<p id="password-strength" class="text-muted">
		{value ? m.password_strength_is({ strength: strength.word() }) : m.password_strength()}
	</p>
	<div class="mt-1 grid grid-cols-4 gap-1" data-strength-bars aria-hidden="true">
		{#each passwordRules as rule, index (rule.id)}
			<span class="h-1 rounded-full {index < met ? strength.colour : 'bg-line'}"></span>
		{/each}
	</div>
	<div id="password-rules" hidden={!open}>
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
</div>
