<script lang="ts">
	import AdminShell from '#lib/ui/admin/AdminShell.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<AdminShell storeName={data.storeName} person={data.person}>
	{@render children()}
</AdminShell>
