<script lang="ts">
	// "Delete" asks first, also without JavaScript.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import { leave } from './leave.ts';

	let { question }: { question: string } = $props();

	const send: SubmitFunction =
		() =>
		async ({ result, update }) => {
			leave.deleted = result.type === 'redirect';
			await update();
			leave.deleted = false;
		};
</script>

<details class="mt-6 max-w-3xl">
	<summary class="btn btn-secondary cursor-pointer list-none">{m.admin_delete()}</summary>
	<form
		method="POST"
		action="?/remove"
		class="card mt-2 grid justify-items-start gap-3 p-4"
		{@attach enhance(send)}
	>
		<p>{question}</p>
		<Button type="submit" variant="secondary">{m.admin_delete_yes()}</Button>
	</form>
</details>
