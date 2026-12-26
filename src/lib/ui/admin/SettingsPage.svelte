<script lang="ts">
	// What the three settings pages share: the heading, what was saved and what went wrong.
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Faults from './Faults.svelte';

	type Props = {
		title: string;
		saved: boolean;
		/** Someone else saved since the form was shown. */
		changed: boolean;
		reload: '/admin/settings/brand' | '/admin/settings/delivery' | '/admin/settings/store';
		faults: { field: string; text: string }[];
		children: Snippet;
	};

	let { title, saved, changed, reload, faults, children }: Props = $props();
</script>

<a href={resolve('/admin/settings')} class="link inline-flex min-h-11 items-center">
	{m.admin_nav_settings()}
</a>
<h1 class="text-2xl font-bold tracking-tight">{title}</h1>

<p role="status" tabindex="-1" data-saved class="mt-2 font-semibold text-brand-800">
	{#if saved}{m.admin_product_saved()}{/if}
</p>

{#if changed}
	<div role="alert" class="card mt-2 grid max-w-3xl justify-items-start gap-2 p-4">
		<p>{m.admin_changed()}</p>
		<a href={resolve(reload)} class="link" data-sveltekit-reload>{m.admin_product_load_newest()}</a>
	</div>
{:else}
	<Faults {faults} />
{/if}

{@render children()}
