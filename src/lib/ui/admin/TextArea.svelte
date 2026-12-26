<script lang="ts">
	// A label, a box for several lines, its hint and its problem.
	type Props = {
		label: string;
		name: string;
		hint?: string;
		error?: string;
		rows?: number;
		value: string;
	};

	let { label, name, hint, error, rows = 3, value = $bindable() }: Props = $props();
	const describedBy = $derived(
		[hint ? `${name}-hint` : '', error ? `${name}-error` : ''].filter(Boolean).join(' ')
	);
</script>

<div>
	<label for={name} class="label">{label}</label>
	<textarea
		id={name}
		{name}
		{rows}
		class="field py-2"
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={describedBy || undefined}
		bind:value></textarea>
	{#if hint}<p id="{name}-hint" class="mt-1.5 text-sm text-muted">{hint}</p>{/if}
	{#if error}<p id="{name}-error" class="error">{error}</p>{/if}
</div>
