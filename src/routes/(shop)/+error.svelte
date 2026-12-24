<script lang="ts">
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';

	// Missing when the layout itself could not load.
	const data = $derived(page.data as Partial<import('./$types').LayoutData>);
</script>

{#if page.status === 404 && data.template && data.shop}
	<data.template.NotFound shop={data.shop} />
{:else}
	<h1 class="shell py-10 text-3xl font-bold">{m.error_title()}</h1>
{/if}
