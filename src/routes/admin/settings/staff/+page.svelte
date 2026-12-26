<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import StaffList from '#lib/ui/admin/StaffList.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.admin_settings_staff()} | {m.admin()}</title></svelte:head>

<StaffList people={data.people} invites={data.invites} done={data.done} failed={form} />
