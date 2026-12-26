<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { smallPicture } from '#lib/ui/picture.ts';
	import { inPlace } from './in-place.ts';
	import Message from './Message.svelte';

	type Props = {
		categories: { id: string; name: string; image: string | null; products: number }[];
	};

	let { categories }: Props = $props();

	let lost = $state(false);
	/** The button pressed, or the other one when the category has reached the end. */
	const move = (id: string, to: string) =>
		inPlace(
			(offline) => (lost = offline),
			() =>
				document.querySelector<HTMLElement>(`[data-move="${id} ${to}"]:not(:disabled)`) ??
				document.querySelector<HTMLElement>(`[data-move^="${id} "]:not(:disabled)`)
		);
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<h1 class="text-2xl font-bold tracking-tight">{m.admin_nav_categories()}</h1>
	<Button href={resolve('/admin/categories/new')}>{m.admin_category_new()}</Button>
</div>

{#if lost}
	<p class="error" role="alert">{m.admin_product_offline()}</p>
{/if}

{#if categories.length}
	<ol class="mt-4 grid max-w-3xl gap-2">
		{#each categories as category, index (category.id)}
			<li class="card flex min-w-0 flex-wrap items-center gap-3 p-3">
				{#if category.image}
					<img
						src={smallPicture(category.image)}
						alt=""
						class="size-14 rounded-control bg-tile object-contain"
					/>
				{:else}
					<span class="grid size-14 place-items-center rounded-control bg-tile text-muted">
						<Icon name="box" class="size-6" />
					</span>
				{/if}
				<span class="min-w-0 grow basis-40 wrap-anywhere">
					<a href={resolve('/admin/categories/[id]', { id: category.id })} class="link">
						{category.name}
					</a>
					<span class="block text-sm text-muted">
						{category.products === 1
							? m.admin_category_products_one()
							: m.admin_category_products_other({ count: category.products })}
					</span>
				</span>
				{#each [['up', m.admin_category_up, index === 0], ['down', m.admin_category_down, index === categories.length - 1]] as const as [to, label, atEnd] (to)}
					<form method="POST" action="?/move" {@attach enhance(move(category.id, to))}>
						<input type="hidden" name="category" value={category.id} />
						<input type="hidden" name="from" value={index} />
						<input type="hidden" name="to" value={to} />
						<Button
							type="submit"
							variant="secondary"
							disabled={atEnd}
							data-move="{category.id} {to}"
							aria-label="{label()}: {category.name}"
						>
							{label()}
						</Button>
					</form>
				{/each}
			</li>
		{/each}
	</ol>
{:else}
	<Message icon="box" title={m.admin_category_none()} text={m.admin_category_none_hint()} />
{/if}
