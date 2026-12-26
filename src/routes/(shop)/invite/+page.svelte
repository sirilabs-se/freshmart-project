<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const Invite = $derived(data.template.Invite);
</script>

<Invite shop={data.shop} {form} page={data} />
