<script lang="ts">
	import { icons, type IconName } from './icons.ts';

	let { name, class: className = 'size-6' }: { name: IconName; class?: string } = $props();
</script>

<!-- Icons only decorate: the text or label next to them says what they mean. -->
<svg
	viewBox="0 0 24 24"
	class={className}
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	<path d={icons[name]} />
</svg>
