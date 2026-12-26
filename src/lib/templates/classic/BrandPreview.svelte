<script lang="ts">
	// The shop's parts that show a store's name and colours, for the owner to try them.
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Logo from './Logo.svelte';

	type Props = { name: string; tagline: string; logo: string | null; style: string };

	let { name, tagline, logo, style }: Props = $props();
</script>

<section aria-labelledby="preview" class="card grid gap-3 p-4">
	<h2 id="preview" class="text-lg font-bold">{m.admin_settings_preview()}</h2>
	<!-- Only checked colours are in the style. A look, not a page: nothing in it can be used. -->
	<div {style} inert class="grid min-w-0 overflow-hidden rounded-control border border-line">
		<div class="bg-white p-3">
			<Logo {name} tagline={tagline || null} {logo} />
		</div>
		<div class="bg-brand-800 px-3 py-2 font-medium text-brand-100">{m.categories()}</div>
		<div class="flex flex-wrap items-center gap-3 bg-page p-3">
			<Button>{m.sign_in()}</Button>
			<span class="rounded-full bg-offer-400 px-2.5 py-1 text-xs font-bold text-ink">
				{m.save_percent({ percent: '20' })}
			</span>
			<span class="font-bold text-offer-800">{m.weekly_deals()}</span>
			<span class="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">
				{m.organic()}
			</span>
		</div>
		<div class="bg-brand-900 p-3">
			<Logo {name} tagline={tagline || null} {logo} onDark />
		</div>
	</div>
</section>
