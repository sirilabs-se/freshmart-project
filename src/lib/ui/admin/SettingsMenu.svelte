<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';

	const pages = [
		{ href: resolve('/admin/settings/brand'), label: m.admin_settings_brand },
		{ href: resolve('/admin/settings/delivery'), label: m.admin_settings_delivery },
		{ href: resolve('/admin/settings/store'), label: m.admin_settings_store },
		{ href: resolve('/admin/settings/staff'), label: m.admin_settings_staff },
		{ href: resolve('/admin/settings/pages'), label: m.admin_settings_pages }
	];
</script>

<h1 class="text-2xl font-bold tracking-tight">{m.admin_nav_settings()}</h1>
<ul class="card mt-4 max-w-3xl divide-y divide-line">
	{#each pages as page (page.href)}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() -->
			<a href={page.href} class="link flex min-h-14 items-center px-4">{page.label()}</a>
		</li>
	{/each}
</ul>
