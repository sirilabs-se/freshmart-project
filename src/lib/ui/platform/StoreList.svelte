<!-- Every store, for platform admin. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import EmptyState from '#lib/ui/EmptyState.svelte';
	import Field from '#lib/ui/Field.svelte';

	type Store = {
		id: string;
		name: string;
		address: string;
		href: string;
		status: 'active' | 'suspended';
		orders: number;
	};

	let { stores, search }: { stores: Store[]; search: string } = $props();
</script>

<svelte:head>
	<title>{m.platform_stores()} | {m.platform_title()}</title>
</svelte:head>

<div class="mx-auto max-w-4xl px-4 py-6">
	<header class="flex flex-wrap items-center justify-between gap-3">
		<p class="font-semibold text-muted">{m.platform_title()}</p>
		<!-- A plain form: without a connection the browser says so, and the page can be reloaded. -->
		<form method="POST" action="?/signOut">
			<Button type="submit" variant="secondary">{m.sign_out()}</Button>
		</form>
	</header>
	<main>
		<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
			<h1 class="text-3xl font-bold tracking-tight">{m.platform_stores()}</h1>
			<Button href={resolve('/platform/stores/new')}>{m.platform_new_store()}</Button>
		</div>
		<form
			method="GET"
			action={resolve('/platform')}
			role="search"
			class="mt-4 flex flex-wrap items-end gap-3"
		>
			<Field
				label={m.platform_search()}
				name="q"
				type="search"
				value={search}
				maxlength={100}
				class="min-w-0 grow"
			/>
			<Button type="submit">{m.search_button()}</Button>
		</form>
		<p class="mt-3 text-sm text-muted" role="status">
			{m.platform_found({ count: stores.length })}
		</p>
		{#if !stores.length}
			<EmptyState
				title={search ? m.platform_no_match() : m.platform_no_stores()}
				text=""
				href={search ? resolve('/platform') : undefined}
				action={search ? m.platform_show_all() : undefined}
			/>
		{:else}
			<ul class="mt-2 grid gap-3">
				{#each stores as store (store.address)}
					<li class="card grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_8rem_12rem]">
						<div class="min-w-0">
							<h2 class="font-bold wrap-anywhere">
								<a href={resolve('/platform/stores/[id]', { id: store.id })} class="link">
									{store.name}
								</a>
							</h2>
							<p class="text-sm wrap-anywhere">
								<span class="sr-only">{m.platform_address()}:</span>
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another hostname -->
								<a href={store.href} class="link">{store.address}</a>
							</p>
						</div>
						<dl class="text-sm">
							<dt class="text-muted">{m.platform_status()}</dt>
							<dd class="font-semibold">
								{store.status === 'active' ? m.platform_active() : m.platform_suspended()}
							</dd>
						</dl>
						<dl class="text-sm">
							<dt class="text-muted">{m.platform_orders()}</dt>
							<dd class="font-semibold tabular-nums">{store.orders}</dd>
						</dl>
					</li>
				{/each}
			</ul>
		{/if}
	</main>
</div>
