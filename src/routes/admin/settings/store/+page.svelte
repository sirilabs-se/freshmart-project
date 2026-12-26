<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import StoreForm from '#lib/ui/admin/StoreForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_settings_store()} | {m.admin()}</title></svelte:head>

{#key data.version}
	<StoreForm
		values={data.values}
		version={data.version}
		key={data.key}
		failed={form}
		saved={data.saved}
	/>
{/key}
