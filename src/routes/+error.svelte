<script lang="ts">
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import NoAccess from '#lib/ui/admin/NoAccess.svelte';
</script>

<!-- For errors outside the shop's own pages, or when the shop's layout could not load. -->
{#if page.status === 403}
	<main class="p-4"><NoAccess /></main>
{:else}
	<main class="p-8">
		{#if page.data.storeName}
			<p class="text-muted">{page.data.storeName}</p>
		{/if}
		<h1 class="text-3xl font-bold">
			{page.status === 404 ? m.not_found_title() : m.error_title()}
		</h1>
		{#if page.status === 404}
			<p>{m.not_found_text()}</p>
		{/if}
	</main>
{/if}
