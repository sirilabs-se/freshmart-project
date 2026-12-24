<!-- Asks for an address to send a new link to. The answer is the same for every address. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { emailProblem, type Problems } from '#lib/domain/account.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import type { AccountForm } from '../types.ts';
	import { enhanceAccountForm, fieldText, fieldError, formError } from './account-form.ts';
	import EmailField from './EmailField.svelte';
	import FormError from './FormError.svelte';

	let { form }: { form: AccountForm | null } = $props();

	let checked = $state<Problems | null>(null);
	const problems = $derived(checked ?? form?.problems ?? {});

	const send = enhanceAccountForm(
		(data) => {
			const problem = emailProblem(fieldText(data, 'email'));
			checked = problem ? { email: problem } : null;
			return !problem;
		},
		() => (checked = null)
	);
</script>

<form method="POST" action="?/link" novalidate {@attach enhance(send)}>
	<FormError message={checked ? undefined : formError(form)} />
	<div class="mt-4 space-y-3.5">
		<EmailField value={form?.email} error={fieldError(problems, 'email')} />
		<Button type="submit" class="w-full">{m.send_link()}</Button>
	</div>
</form>
