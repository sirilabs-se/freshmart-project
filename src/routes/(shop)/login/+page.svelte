<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const SignIn = $derived(data.template.SignIn);
</script>

<SignIn shop={data.shop} {form} next={data.next} />
