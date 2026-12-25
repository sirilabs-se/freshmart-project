<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';

	type Props = { name: string; role: string; storeName: string };

	let { name, role, storeName }: Props = $props();

	const initials = $derived(
		name
			.split(' ')
			.map((part) => part[0])
			.slice(0, 2)
			.join('')
			.toUpperCase()
	);
	const languages = $derived([
		{ locale: 'sv', name: m.language_sv() },
		{ locale: 'en', name: m.language_en() }
	]);
	const link =
		'flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left font-medium transition-colors hover:bg-tile';
</script>

<!-- A popover: it opens and closes without JavaScript too. -->
<button
	type="button"
	popovertarget="admin-account"
	aria-label={m.admin_account({ name })}
	class="flex min-h-11 items-center gap-2 rounded-control px-1.5 transition-colors hover:bg-tile"
>
	<span
		class="grid size-9 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800"
		aria-hidden="true"
	>
		{initials}
	</span>
	<span class="hidden max-w-48 text-left leading-tight sm:block">
		<span class="block font-semibold wrap-anywhere">{name}</span>
		<span class="block text-xs text-muted">{role}</span>
	</span>
	<Icon name="down" class="size-4 text-muted" />
</button>
<div
	id="admin-account"
	popover
	class="fixed inset-auto top-16 right-4 m-0 w-72 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-white p-2 text-ink shadow-float"
>
	<div class="px-3 py-2">
		<p class="font-semibold wrap-anywhere">{name}</p>
		<p class="text-sm wrap-anywhere text-muted">{role} · {storeName}</p>
	</div>
	<!-- A plain form, so it works without JavaScript. The page reloads in the chosen language. -->
	<form method="POST" action={resolve('/(shop)/language')} class="border-y border-line px-3 py-2">
		<input type="hidden" name="back" value={page.url.pathname + page.url.search} />
		<fieldset>
			<legend class="mb-1 text-sm font-semibold text-muted">{m.language()}</legend>
			<div class="grid grid-cols-2 gap-2">
				{#each languages as language (language.locale)}
					<button
						type="submit"
						name="locale"
						value={language.locale}
						lang={language.locale}
						aria-current={getLocale() === language.locale ? 'true' : undefined}
						class="btn btn-secondary px-2 aria-[current=true]:border-brand-800 aria-[current=true]:bg-brand-50 aria-[current=true]:text-brand-800"
					>
						{language.name}
					</button>
				{/each}
			</div>
		</fieldset>
	</form>
	<a href={resolve('/(shop)')} class="{link} mt-1">
		<Icon name="store" class="size-5 text-muted" />{m.to_the_shop()}
	</a>
	<form method="POST" action={resolve('/(shop)/logout')}>
		<button type="submit" class={link}>
			<Icon name="logout" class="size-5 text-muted" />{m.sign_out()}
		</button>
	</form>
</div>
