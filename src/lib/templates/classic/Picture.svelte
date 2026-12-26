<script lang="ts">
	import Icon from '#lib/ui/Icon.svelte';
	import { pictureSet } from '#lib/ui/picture.ts';

	type Props = {
		image: string | null;
		class?: string;
		/** Loads only when it comes near the screen. Off for pictures at the top of a page. */
		lazy?: boolean;
		/** How wide it is shown, so that the browser takes the file that fits. */
		sizes?: string;
	};

	let { image, class: className = '', lazy = true, sizes = '200px' }: Props = $props();
</script>

<!-- Pictures only decorate: the name beside them says what they show. -->
{#if image}
	<img
		src={image}
		srcset={pictureSet(image)}
		sizes={pictureSet(image) && sizes}
		alt=""
		width="200"
		height="200"
		loading={lazy ? 'lazy' : 'eager'}
		class="aspect-square h-auto object-contain {className}"
	/>
{:else}
	<span class="grid aspect-square place-items-center text-control {className}">
		<span class="grid size-3/5 place-items-center rounded-full bg-tile">
			<Icon name="bag" class="size-1/2" />
		</span>
	</span>
{/if}
