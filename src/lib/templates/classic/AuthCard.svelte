<!-- The card of the sign-in pages: a green side, on wider screens, and the page's own part. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { IconName } from '#lib/ui/icons.ts';
	import { seedlingPath } from '#lib/ui/seedling.ts';

	type Props = {
		heading: string;
		text: string;
		points?: string[];
		/** Instead of the store's seedling. */
		icon?: IconName;
		note?: { title: string; text: string };
		/** A question and a link below it. */
		action?: { text: string; label: string; href: string };
		children: Snippet;
	};

	let { heading, text, points = [], icon, note, action, children }: Props = $props();
</script>

<div class="shell grid justify-items-center py-4">
	<div
		class="grid w-full max-w-md grid-cols-1 overflow-hidden rounded-card border border-line bg-white shadow-card md:max-w-4xl md:grid-cols-2"
	>
		<div
			class="hidden flex-col items-center justify-center bg-brand-800 bg-linear-to-br from-brand-800 to-brand-600 p-8 text-center text-white md:flex [&_:focus-visible]:outline-white"
		>
			<span class="grid size-16 place-items-center rounded-full bg-white text-brand-800">
				{#if icon}
					<Icon name={icon} class="size-7" />
				{:else}
					<svg viewBox="0 0 512 512" class="size-7" aria-hidden="true" focusable="false">
						<path fill="currentColor" d={seedlingPath} />
					</svg>
				{/if}
			</span>
			<p class="mt-5 text-3xl font-bold tracking-tight text-balance wrap-anywhere">{heading}</p>
			<p class="mt-3 max-w-sm text-balance text-brand-100">{text}</p>
			{#if points.length}
				<ul class="mt-6 space-y-3 text-left">
					{#each points as point (point)}
						<li class="flex items-center gap-3 wrap-anywhere">
							<span
								class="grid size-4 shrink-0 place-items-center rounded-full bg-offer-400 text-brand-900"
							>
								<Icon name="check" class="size-3" />
							</span>
							{point}
						</li>
					{/each}
				</ul>
			{/if}
			{#if note}
				<div class="mt-7 w-full max-w-sm rounded-card bg-brand-700 p-4 text-sm">
					<p class="mb-2 flex items-center justify-center gap-2 font-semibold">
						<Icon name="shield" class="size-4 shrink-0" />{note.title}
					</p>
					<p class="text-brand-100">{note.text}</p>
				</div>
			{/if}
			{#if action}
				<div class="mt-7 w-full max-w-sm rounded-card bg-brand-700 p-4">
					<p class="mb-3 text-sm wrap-anywhere">{action.text}</p>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller passes an href made with resolve() -->
					<a href={action.href} class="btn w-full bg-offer-400 text-ink hover:opacity-90">
						{action.label}
					</a>
				</div>
			{/if}
		</div>
		<div class="min-w-0 self-center p-5 sm:p-8">
			<div class="mx-auto max-w-sm">{@render children()}</div>
		</div>
	</div>
</div>
