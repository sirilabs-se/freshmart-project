<script lang="ts">
	import { page } from '$app/state';
	import AdminShell from '#lib/ui/admin/AdminShell.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<!-- A packing slip is printed: it has no menu. A customer is still shown "No access". -->
{#if data.person && page.route.id === '/admin/orders/[number]/slip'}
	{@render children()}
{:else}
	<AdminShell storeName={data.storeName} person={data.person}>
		{@render children()}
	</AdminShell>
{/if}
