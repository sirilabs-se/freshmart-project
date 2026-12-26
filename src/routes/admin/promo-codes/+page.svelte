<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import PromoList from '#lib/ui/admin/PromoList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_nav_promo_codes()} | {m.admin()}</title></svelte:head>

<PromoList codes={data.codes} />
