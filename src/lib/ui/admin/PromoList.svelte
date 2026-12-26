<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CodeStatus } from '#lib/domain/promo-form.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Message from './Message.svelte';

	type Props = {
		codes: {
			id: string;
			code: string;
			percent: number;
			firstDay: string;
			lastDay: string;
			firstOrderOnly: boolean;
			status: CodeStatus;
			orders: number;
			cancelled: number;
		}[];
	};

	let { codes }: Props = $props();

	const statusName = {
		works: m.admin_promo_works,
		planned: m.admin_promo_planned,
		expired: m.admin_promo_expired,
		off: m.admin_promo_off
	};
	const usedText = (orders: number, cancelled: number) =>
		cancelled
			? m.admin_promo_orders_cancelled({ count: orders, cancelled })
			: m.admin_promo_orders({ count: orders });
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<h1 class="text-2xl font-bold tracking-tight">{m.admin_nav_promo_codes()}</h1>
	<Button href={resolve('/admin/promo-codes/new')}>{m.admin_promo_new()}</Button>
</div>

{#if codes.length}
	<ul class="mt-4 grid gap-2 md:grid-cols-2 lg:grid-cols-1">
		{#each codes as promo (promo.id)}
			<li
				class="card grid min-w-0 gap-1 p-3 lg:grid-cols-[minmax(0,2fr)_5rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)] lg:items-center lg:gap-3"
			>
				<span class="min-w-0 wrap-anywhere">
					<a href={resolve('/admin/promo-codes/[id]', { id: promo.id })} class="link">
						{promo.code}
					</a>
					{#if promo.firstOrderOnly}
						<span class="block text-sm text-muted">{m.admin_promo_first_order()}</span>
					{/if}
				</span>
				<span class="font-semibold tabular-nums">{promo.percent} %</span>
				<span class="text-sm">
					{m.admin_promo_dates({
						from: promo.firstDay || '…',
						to: promo.lastDay || '…'
					})}
				</span>
				<span class="text-sm font-semibold">{statusName[promo.status]()}</span>
				<span class="text-sm text-muted">{usedText(promo.orders, promo.cancelled)}</span>
			</li>
		{/each}
	</ul>
{:else}
	<Message icon="note" title={m.admin_promo_none()} text={m.admin_promo_none_hint()} />
{/if}
