<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import SettingsMenu from '#lib/ui/admin/SettingsMenu.svelte';
</script>

<svelte:head><title>{m.admin_nav_settings()} | {m.admin()}</title></svelte:head>

<SettingsMenu />
