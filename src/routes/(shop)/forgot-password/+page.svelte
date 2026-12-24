<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ForgotPassword = $derived(data.template.ForgotPassword);
</script>

<ForgotPassword shop={data.shop} {form} sentTo={data.sentTo} />
