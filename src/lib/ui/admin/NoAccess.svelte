<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
</script>

<svelte:head>
	<title>{m.denied_title()}</title>
</svelte:head>

<div class="card mx-auto mt-8 grid max-w-md justify-items-center gap-2 p-8 text-center">
	<Icon name="lock" class="size-10 text-muted" />
	<h1 class="text-xl font-bold">{m.denied_title()}</h1>
	<p class="text-muted">{m.denied_text()}</p>
	<Button href={resolve('/(shop)')} class="mt-4">{m.to_the_shop()}</Button>
</div>
