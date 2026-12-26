<script lang="ts">
	import { resolve } from '$app/paths';
	import { seedlingPath } from '#lib/ui/seedling.ts';

	type Props = {
		name: string;
		tagline: string | null;
		/** The language of the tagline, when it differs from the page's. */
		taglineLang?: string;
		/** The store's own picture, in place of the standard mark. */
		logo?: string | null;
		onDark?: boolean;
	};

	let { name, tagline, taglineLang, logo = null, onDark = false }: Props = $props();
</script>

<a
	href={resolve('/(shop)')}
	class="flex min-h-11 w-fit max-w-full min-w-0 items-center gap-3 rounded-control {onDark
		? 'text-white'
		: 'text-brand-800'}"
>
	{#if logo}
		<!-- One height for a wide and a tall one; a wide one is held to a width. -->
		<img
			src={logo}
			alt=""
			class="h-10 w-auto max-w-24 shrink-0 rounded-control object-contain sm:max-w-32 md:h-12 lg:max-w-24 xl:max-w-32 {onDark
				? 'bg-white p-1'
				: ''}"
		/>
	{:else}
		<span
			class="grid size-10 shrink-0 place-items-center rounded-control md:size-12 {onDark
				? 'bg-white text-brand-800'
				: 'bg-brand-800 text-white'}"
		>
			<svg viewBox="0 0 512 512" class="size-5" aria-hidden="true" focusable="false">
				<path fill="currentColor" d={seedlingPath} />
			</svg>
		</span>
	{/if}
	<span class="min-w-0 wrap-anywhere">
		<!-- Smaller beside a picture on a narrow desktop, where the header has little room. -->
		<span
			class="block text-lg leading-tight font-bold md:text-2xl md:leading-7 {logo
				? 'lg:text-xl lg:leading-6 xl:text-2xl xl:leading-7'
				: ''}"
		>
			{name}
		</span>
		{#if tagline}
			<span
				class="hidden text-xs md:block {onDark ? 'text-brand-100' : 'text-muted'}"
				lang={taglineLang}
			>
				{tagline}
			</span>
		{/if}
	</span>
</a>
