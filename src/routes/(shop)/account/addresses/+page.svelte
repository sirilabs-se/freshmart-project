<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const Addresses = $derived(data.template.Addresses);
</script>

<Addresses shop={data.shop} addresses={data.addresses} view={data.view} {form} done={data.done} />
