<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
</script>

<svelte:head>
	<title>{m.admin_nav_deliveries().replaceAll('\u00ad', '')} | {m.admin()}</title>
</svelte:head>

<h1 class="text-2xl font-bold tracking-tight">
	{m.admin_nav_deliveries().replaceAll('\u00ad', '')}
</h1>
<p class="mt-2 text-muted">{m.admin_not_ready()}</p>
