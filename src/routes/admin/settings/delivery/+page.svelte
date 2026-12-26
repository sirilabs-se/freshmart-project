<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import DeliveryForm from '#lib/ui/admin/DeliveryForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_settings_delivery()} | {m.admin()}</title></svelte:head>

{#key data.version}
	<DeliveryForm
		values={data.values}
		version={data.version}
		key={data.key}
		failed={form}
		saved={data.saved}
	/>
{/key}
