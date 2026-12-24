<script lang="ts">
	// The search field: a plain GET form to /search. With JavaScript it is also a combobox that
	// suggests categories and products while someone types.
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { formatSize } from '#lib/domain/format-product.ts';
	import { latestAnswer } from '#lib/latest-answer.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';
	import type { Suggestions } from '../types.ts';
	import Picture from './Picture.svelte';

	let { storeLang }: { storeLang?: string } = $props();
	const uid = $props.id();
	const listId = `${uid}-list`;

	// What was searched for, on the search page.
	const searched = $derived<string>(page.data.list?.query.q ?? '');
	let text = $derived(searched);

	let mounted = $state(false);
	onMount(() => (mounted = true));

	let found = $state<Suggestions | null>(null);
	let closed = $state(false);
	let active = $state(-1);

	const suggestions = latestAnswer<Suggestions>(
		async (query, signal) => {
			const address = resolve('/(shop)/search/suggestions');
			const response = await fetch(`${address}?q=${encodeURIComponent(query)}`, { signal });
			if (!response.ok) throw new Error(String(response.status));
			return (await response.json()) as Suggestions;
		},
		(answer) => {
			found = answer;
			active = -1;
		}
	);

	const options = $derived([
		...(found?.categories ?? []).map((category) => ({
			href: resolve('/(shop)/c/[category]', { category: category.slug }),
			category,
			product: null
		})),
		...(found?.products ?? []).map((product) => ({
			href: resolve('/(shop)/[...path]', { path: `p/${product.slug}` }),
			category: null,
			product
		}))
	]);
	const open = $derived(!closed && options.length > 0);

	function clear() {
		suggestions.cancel();
		found = null;
		active = -1;
	}

	function typed() {
		closed = false;
		active = -1;
		if (text.trim().length < 2) clear();
		else suggestions.ask(text);
	}

	function close() {
		closed = true;
		active = -1;
	}

	afterNavigate(({ type }) => {
		// It also runs on the first load, when someone may already have typed.
		if (type === 'enter') return;
		clear();
		text = searched;
	});

	function choose(href: string) {
		clear();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
		void goto(href);
	}

	function move(to: number) {
		active = (to + options.length) % options.length;
		document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
	}

	function key(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (!open) {
			if (event.key === 'ArrowDown' && options.length) {
				closed = false;
				event.preventDefault();
			}
			return;
		}
		if (event.key === 'ArrowDown') move(active + 1);
		else if (event.key === 'ArrowUp') move(active === -1 ? options.length - 1 : active - 1);
		else if (event.key === 'Escape') close();
		else if (event.key === 'Enter' && active !== -1) choose(options[active].href);
		else return;
		event.preventDefault();
	}

	const status = $derived(
		!open
			? ''
			: options.length === 1
				? m.suggestion_count_one()
				: m.suggestion_count({ count: String(options.length) })
	);
</script>

<form
	action={resolve('/(shop)/search')}
	method="GET"
	role="search"
	class="relative"
	onsubmit={clear}
>
	<label for="{uid}-search" class="sr-only">{m.search_label()}</label>
	<input
		id="{uid}-search"
		name="q"
		type="search"
		required
		pattern=".*\S.*"
		maxlength="100"
		bind:value={text}
		placeholder={m.search_label()}
		autocomplete="off"
		role={mounted ? 'combobox' : undefined}
		aria-autocomplete={mounted ? 'list' : undefined}
		aria-expanded={mounted ? open : undefined}
		aria-controls={mounted ? listId : undefined}
		aria-activedescendant={open && active !== -1 ? `${listId}-${active}` : undefined}
		oninput={typed}
		onfocus={() => (closed = false)}
		onblur={close}
		onkeydown={key}
		class="field pr-14"
	/>
	<button
		class="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-control bg-brand-800 text-white transition-colors duration-200 hover:bg-brand-700"
		aria-label={m.search_button()}
	>
		<Icon name="search" />
	</button>
	<!-- Keeps the focus in the field while a suggestion is clicked. -->
	<ul
		id={listId}
		role="listbox"
		aria-label={m.suggestions()}
		hidden={!open}
		onmousedown={(event) => event.preventDefault()}
		class="absolute inset-x-0 top-full z-50 mt-1.5 max-h-[60vh] animate-enter overflow-y-auto rounded-control border border-line bg-white p-2 shadow-float"
	>
		{#each options as option, index (option.href)}
			<!-- The keys are handled by the field, which keeps the focus. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li
				id="{listId}-{index}"
				role="option"
				aria-selected={index === active}
				onclick={() => choose(option.href)}
				class="flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-3 py-1.5 transition-colors hover:bg-brand-50 aria-selected:bg-brand-100"
			>
				{#if option.category}
					<span class="grid size-10 shrink-0 place-items-center text-brand-800">
						<Icon name="search" class="size-5" />
					</span>
					<span class="min-w-0 font-semibold wrap-anywhere">
						<!-- The sentence ends with the name in both languages; the name keeps its own. -->
						{m.all_in({ name: '' }).trim()}
						<span lang={option.category.name ? storeLang : undefined}>
							{option.category.name ??
								(option.category.slug === 'organic' ? m.organic() : m.weekly_deals())}
						</span>
					</span>
				{:else}
					<Picture image={option.product.image} class="size-10 shrink-0" />
					<span class="min-w-0 grow">
						<span class="block truncate font-semibold" lang={storeLang}>{option.product.name}</span>
						<span class="block truncate text-sm text-muted">
							{formatSize(option.product.netQuantity, option.product.netUnit, getLocale())}{option
								.product.isAvailable
								? ''
								: `, ${m.out_of_stock()}`}
						</span>
					</span>
					<span class="shrink-0 text-sm font-semibold tabular-nums">
						{formatAmount(option.product.priceOre, getLocale())}
					</span>
				{/if}
			</li>
		{/each}
	</ul>
	<div role="status" class="sr-only">{status}</div>
</form>
