<script lang="ts">
	import Icon from '#lib/ui/Icon.svelte';

	type Props = {
		image: string | null;
		class?: string;
		/** Loads only when it comes near the screen. Off for pictures at the top of a page. */
		lazy?: boolean;
	};

	let { image, class: className = '', lazy = true }: Props = $props();
</script>

<!-- Pictures only decorate: the name beside them says what they show. -->
{#if image}
	<img
		src={image}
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
