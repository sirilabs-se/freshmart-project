<script lang="ts">
	import { resolve } from '$app/paths';
	import { getCart } from '#lib/cart-state.svelte.ts';
	import { formatAmount } from '#lib/domain/format-amount.ts';
	import { formatSize } from '#lib/domain/format-product.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Icon from '#lib/ui/Icon.svelte';
	import CartForm from './CartForm.svelte';
	import Picture from './Picture.svelte';
	import QuantityControl from './QuantityControl.svelte';

	type Props = {
		/** The language of the store's own texts, when it differs from the page's. */
		storeLang?: string;
		say?: (text: string) => void;
		/** Where the focus goes when the line that had it is gone. */
		lost: () => void;
	};

	let { storeLang, say, lost }: Props = $props();

	const cart = getCart();
</script>

{#snippet total(ore: number | null, className: string)}
	<p class="font-semibold tabular-nums {className}">
		{ore === null ? '' : formatAmount(ore, getLocale())}
	</p>
{/snippet}

<ul class="divide-y divide-line">
	{#each cart.view.lines as line (line.productId)}
		<li
			data-cart-control
			class="grid grid-cols-[4.5rem_1fr] gap-x-4 py-4 sm:grid-cols-[4.5rem_1fr_auto]"
		>
			<span class="self-start rounded-control bg-tile p-2 sm:row-span-2">
				<Picture image={line.image} lazy class="w-full" />
			</span>
			<div class="min-w-0 wrap-anywhere">
				{#if line.slug}
					<a
						href={resolve('/(shop)/p/[slug]', { slug: line.slug })}
						lang={storeLang}
						class="font-semibold hover:underline"
					>
						{line.name}
					</a>
				{:else}
					<span lang={storeLang} class="font-semibold">{line.name}</span>
				{/if}
				{#if line.unitPriceOre === null}
					<p class="text-sm font-semibold text-danger">{m.cart_line_unavailable()}</p>
				{:else}
					<p class="text-sm text-muted tabular-nums">
						{[
							line.netQuantity && line.netUnit
								? formatSize(line.netQuantity, line.netUnit, getLocale())
								: null,
							m.cart_each({ price: formatAmount(line.unitPriceOre, getLocale()) })
						]
							.filter(Boolean)
							.join(', ')}
					</p>
				{/if}
			</div>
			<!-- On narrow screens the total is on the row below, so that the name has room. -->
			{@render total(line.lineTotalOre, 'hidden text-right sm:block')}
			<div class="col-span-2 mt-2 flex items-center justify-between gap-2 sm:col-start-2">
				<div class="w-32">
					{#if line.unitPriceOre !== null}
						<QuantityControl product={{ id: line.productId, name: line.name }} {say} {lost} />
					{/if}
				</div>
				{@render total(line.lineTotalOre, 'sm:hidden')}
				<CartForm change="remove" productId={line.productId} {say} {lost}>
					<button
						type="submit"
						class="icon-btn text-muted hover:text-danger"
						aria-label={m.cart_remove({ name: line.name })}
					>
						<Icon name="trash" class="size-5" />
					</button>
				</CartForm>
			</div>
		</li>
	{/each}
</ul>
