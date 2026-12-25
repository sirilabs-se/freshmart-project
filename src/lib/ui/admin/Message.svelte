<!-- What a page shows instead of its content: nothing found, nothing yet or an error. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { IconName } from '#lib/ui/icons.ts';

	type Props = { icon: IconName; title: string; text: string; children?: Snippet };

	let { icon, title, text, children }: Props = $props();
</script>

<div class="card grid justify-items-center gap-2 px-6 py-12 text-center">
	<span class="grid size-14 place-items-center rounded-full bg-tile text-muted">
		<Icon name={icon} class="size-7" />
	</span>
	<h2 class="mt-2 text-lg font-bold wrap-anywhere">{title}</h2>
	<p class="max-w-md text-muted">{text}</p>
	{@render children?.()}
</div>
