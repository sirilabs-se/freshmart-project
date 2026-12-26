<!-- An admin page that could not be shown, inside the admin's layout. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import Message from '#lib/ui/admin/Message.svelte';
	import NoAccess from '#lib/ui/admin/NoAccess.svelte';
	import Button from '#lib/ui/Button.svelte';

	// What was looked for, and the list it would be in.
	const missing = $derived.by(() => {
		const route = page.route.id ?? '';
		if (route.startsWith('/admin/categories'))
			return {
				title: m.admin_category_not_found(),
				list: resolve('/admin/categories'),
				name: m.admin_nav_categories()
			};
		if (route.startsWith('/admin/promo-codes'))
			return {
				title: m.admin_promo_not_found(),
				list: resolve('/admin/promo-codes'),
				name: m.admin_nav_promo_codes()
			};
		if (route.startsWith('/admin/products'))
			return {
				title: m.admin_product_not_found(),
				list: resolve('/admin/products'),
				name: m.admin_nav_products()
			};
		return {
			title: m.admin_order_not_found(),
			list: resolve('/admin/orders'),
			name: m.admin_nav_orders()
		};
	});
	const title = $derived(page.status === 404 ? missing.title : m.admin_load_failed_title());
</script>

<!-- "No access" names its own page. -->
<svelte:head>
	{#if page.status !== 403}<title>{title} | {m.admin()}</title>{/if}
</svelte:head>

{#if page.status === 403}
	<NoAccess />
{:else if page.status === 404}
	<h1 class="text-2xl font-bold">{missing.title}</h1>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made with resolve() -->
	<Button href={missing.list} class="mt-4">{missing.name.replaceAll('\u00ad', '')}</Button>
{:else}
	<div role="alert">
		<Message icon="alert" title={m.admin_load_failed_title()} text={m.admin_load_failed_text()}>
			<Button href={page.url.pathname + page.url.search} data-sveltekit-reload class="mt-4">
				{m.admin_try_again()}
			</Button>
		</Message>
	</div>
{/if}
