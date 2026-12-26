<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import PromoForm from '#lib/ui/admin/PromoForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_promo_new()} | {m.admin()}</title></svelte:head>

<PromoForm values={data.values} key={data.key} failed={form} />
