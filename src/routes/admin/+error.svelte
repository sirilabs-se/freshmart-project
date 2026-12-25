<!-- An admin page that could not be shown, inside the admin's layout. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import Message from '#lib/ui/admin/Message.svelte';
	import NoAccess from '#lib/ui/admin/NoAccess.svelte';
	import Button from '#lib/ui/Button.svelte';

	const title = $derived(
		page.status === 404 ? m.admin_order_not_found() : m.admin_load_failed_title()
	);
</script>

<!-- "No access" names its own page. -->
<svelte:head>
	{#if page.status !== 403}<title>{title} | {m.admin()}</title>{/if}
</svelte:head>

{#if page.status === 403}
	<NoAccess />
{:else if page.status === 404}
	<h1 class="text-2xl font-bold">{m.admin_order_not_found()}</h1>
	<Button href={resolve('/admin/orders')} class="mt-4">
		{m.admin_nav_orders().replaceAll('\u00ad', '')}
	</Button>
{:else}
	<div role="alert">
		<Message icon="alert" title={m.admin_load_failed_title()} text={m.admin_load_failed_text()}>
			<Button href={page.url.pathname + page.url.search} data-sveltekit-reload class="mt-4">
				{m.admin_try_again()}
			</Button>
		</Message>
	</div>
{/if}
