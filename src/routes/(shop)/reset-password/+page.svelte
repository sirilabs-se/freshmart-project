<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ResetPassword = $derived(data.template.ResetPassword);
</script>

<ResetPassword shop={data.shop} {form} page={data} />
