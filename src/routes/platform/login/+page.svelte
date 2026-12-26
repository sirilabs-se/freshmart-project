<script lang="ts">
	import SignInForm from '#lib/ui/platform/SignInForm.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<SignInForm {form} />
