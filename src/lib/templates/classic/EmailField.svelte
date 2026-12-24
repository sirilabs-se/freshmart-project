<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import Field from '#lib/ui/Field.svelte';

	type Props = { value: string | undefined; error: string | undefined };

	let { value, error }: Props = $props();
</script>

<Field
	label={m.email_address()}
	icon="mail"
	name="email"
	type="email"
	autocomplete="email"
	required
	placeholder={m.email_placeholder()}
	{value}
	{error}
	autofocus={!!error}
/>
