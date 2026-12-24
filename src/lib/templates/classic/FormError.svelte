<!-- A problem with the form as a whole. It gets the focus, with and without JavaScript. -->
<script lang="ts">
	let { message }: { message: string | undefined } = $props();
</script>

{#if message}
	<!-- svelte-ignore a11y_autofocus (the answer to a form starts at its problem) -->
	<p
		role="alert"
		tabindex="-1"
		autofocus
		class="mt-4 rounded-control border border-danger p-4 font-medium text-danger"
	>
		{message}
	</p>
{/if}
