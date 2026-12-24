<script lang="ts">
	// The filter form. A plain GET form: without JavaScript the button sends it, with JavaScript
	// each change is applied at once.
	import { onMount } from 'svelte';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { ProductList } from '../types.ts';

	type Props = {
		id: string;
		list: ProductList;
		storeLang?: string;
		/** `slider` says that the price slider made the change. */
		onchange: (form: HTMLFormElement, slider: boolean) => void;
	};

	let { id, list, storeLang, onchange }: Props = $props();

	// The slider needs JavaScript to show its value; without it the price is typed.
	let mounted = $state(false);
	onMount(() => (mounted = true));

	const max = $derived(list.query.max ?? list.options.maxLimit);
	// Follows the slider while it moves.
	let sliding = $derived(max);
	const amount = (kr: number) => formatAmount(kr * 100, getLocale(), { trimZeros: true });
</script>

{#snippet check(name: string, value: string, label: string, checked: boolean, lang?: string)}
	<label class="flex min-h-11 items-center gap-3">
		<input type="checkbox" {name} {value} {checked} class="size-5 shrink-0" />
		<span class="min-w-0 wrap-anywhere" {lang}>{label}</span>
	</label>
{/snippet}

<form
	{id}
	method="GET"
	action={list.path}
	class="space-y-7"
	onchange={(event) =>
		onchange(event.currentTarget, (event.target as HTMLInputElement).type === 'range')}
	onsubmit={(event) => {
		event.preventDefault();
		onchange(event.currentTarget, false);
	}}
>
	{#if list.query.q !== undefined}
		<input type="hidden" name="q" value={list.query.q} />
	{/if}
	{#if list.options.types.length}
		<fieldset>
			<legend class="mb-1 font-bold">{m.filter_type()}</legend>
			{#each list.options.types as type (type)}
				{@render check('type', type, type, list.query.types.includes(type), storeLang)}
			{/each}
		</fieldset>
	{/if}
	<fieldset>
		<legend class="mb-1 font-bold">{m.filter_show_only()}</legend>
		{#if list.slug !== 'organic'}
			{@render check('organic', '1', m.organic(), list.query.organic)}
		{/if}
		{@render check('swedish', '1', m.filter_swedish(), list.query.swedish)}
		{#if list.slug !== 'deals'}
			{@render check('offer', '1', m.filter_offer(), list.query.offer)}
		{/if}
	</fieldset>
	<div>
		<label for="{id}-max" class="flex flex-wrap justify-between gap-x-2 font-bold">
			{m.filter_max()}
			{#if mounted}<span class="font-normal text-muted tabular-nums">{amount(sliding)}</span>{/if}
		</label>
		{#if mounted}
			<input
				id="{id}-max"
				name="max"
				type="range"
				min="10"
				max={list.options.maxLimit}
				step="1"
				value={max}
				aria-valuetext={amount(sliding)}
				oninput={(event) => (sliding = event.currentTarget.valueAsNumber)}
				class="mt-1 h-11 w-full"
			/>
		{:else}
			<noscript>
				<input
					id="{id}-max"
					name="max"
					type="number"
					min="0"
					step="1"
					value={list.query.max ?? ''}
					class="field mt-1"
				/>
			</noscript>
		{/if}
	</div>
	<noscript>
		<button type="submit" class="btn btn-primary w-full">{m.show_products()}</button>
	</noscript>
</form>
