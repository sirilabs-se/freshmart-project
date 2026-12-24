<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const VerifyEmail = $derived(data.template.VerifyEmail);
</script>

<VerifyEmail shop={data.shop} {form} page={data} />
