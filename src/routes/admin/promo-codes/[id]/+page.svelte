<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import PromoForm from '#lib/ui/admin/PromoForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{data.promo.values.code} | {m.admin()}</title></svelte:head>

<!-- A saved one gives a new form, with what is now stored. -->
{#key `${data.promo.id} ${data.promo.version}`}
	<PromoForm
		values={data.promo.values}
		key={data.key}
		promo={data.promo}
		failed={form}
		saved={data.saved}
	/>
{/key}
