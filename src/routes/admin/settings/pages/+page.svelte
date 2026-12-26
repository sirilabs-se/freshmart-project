<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import PageList from '#lib/ui/admin/PageList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_settings_pages()} | {m.admin()}</title></svelte:head>

<PageList pages={data.pages} defaultLocale={data.defaultLocale} />
