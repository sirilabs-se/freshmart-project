<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import BrandPreview from '#lib/templates/classic/BrandPreview.svelte';
	import BrandForm from '#lib/ui/admin/BrandForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_settings_brand()} | {m.admin()}</title></svelte:head>

<!-- A saved one gives a new form, with what is now stored. -->
{#key data.version}
	<BrandForm
		values={data.values}
		version={data.version}
		key={data.key}
		logo={data.logo}
		favicon={data.favicon}
		failed={form}
		saved={data.saved}
	>
		{#snippet preview(name, tagline, style)}
			<BrandPreview {name} {tagline} {style} logo={data.logo} />
		{/snippet}
	</BrandForm>
{/key}
