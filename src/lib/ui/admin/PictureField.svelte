<script lang="ts">
	// Choosing, seeing and removing a picture in an admin form.
	import { pictureLimits } from '#lib/domain/product-form.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { smallPicture } from '#lib/ui/picture.ts';

	type Props = {
		/** The field's name, when a form has more than one picture. */
		name?: string;
		/** The name of the box that removes it. */
		removeName?: string;
		legend?: string;
		hint?: string;
		maxBytes?: number;
		/** What is said about a file that is larger. */
		tooBigText?: string;
		/** The picture that is saved. */
		current: string | null;
		removable: boolean;
		/** What the server said about the last file. */
		error?: string;
		/** Shown when there is no picture and one is expected. */
		missing?: string;
		dirty?: boolean;
		/** The chosen file as it looks, before it is saved. */
		chosen?: string | null;
		/** Whether the box that removes the picture is ticked. */
		removing?: boolean;
	};

	let {
		name = 'picture',
		removeName = 'removePicture',
		legend = m.admin_product_picture(),
		hint = m.admin_product_picture_hint(),
		maxBytes = pictureLimits.bytes,
		tooBigText = m.admin_product_error_picture_too_big(),
		current,
		removable,
		error,
		missing,
		dirty = $bindable(false),
		chosen = $bindable(null),
		removing = $bindable(false)
	}: Props = $props();

	let tooBig = $state(false);
	$effect(() => {
		dirty = !!chosen || removing;
	});

	function choose(input: HTMLInputElement) {
		if (chosen) URL.revokeObjectURL(chosen);
		const file = input.files?.[0];
		tooBig = !!file && file.size > maxBytes;
		// Not sent: the server would refuse the whole request.
		if (tooBig) input.value = '';
		chosen = file && !tooBig ? URL.createObjectURL(file) : null;
	}
</script>

<fieldset class="card grid min-w-0 gap-3 p-4">
	<legend class="float-left w-full text-lg font-bold">{legend}</legend>
	{#if chosen || current}
		<img
			src={chosen ?? smallPicture(current!)}
			alt={chosen ? m.admin_product_picture_chosen() : m.admin_product_picture_current()}
			width="200"
			height="200"
			class="size-50 max-w-full rounded-control bg-tile object-contain"
		/>
	{:else if missing}
		<p>{missing}</p>
	{/if}
	<div>
		<label for={name} class="label">
			{current ? m.admin_product_picture_replace() : m.admin_product_picture_choose()}
		</label>
		<input
			id={name}
			type="file"
			{name}
			accept="image/jpeg,image/png,image/webp"
			class="min-h-11 w-full min-w-0 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-control file:bg-white file:px-4 file:font-semibold file:text-brand-800"
			aria-invalid={error || tooBig ? 'true' : undefined}
			aria-describedby="{name}-hint{error || tooBig ? ` ${name}-error` : ''}"
			onchange={(event) => choose(event.currentTarget)}
		/>
		<p id="{name}-hint" class="mt-1.5 text-sm text-muted">{hint}</p>
		{#if tooBig}
			<p id="{name}-error" class="error" role="alert">{tooBigText}</p>
		{:else if error}
			<p id="{name}-error" class="error">{error}</p>
		{/if}
	</div>
	{#if current && removable}
		<label class="flex min-h-11 items-center gap-3">
			<input type="checkbox" name={removeName} class="size-5 shrink-0" bind:checked={removing} />
			{m.admin_product_picture_remove()}
		</label>
	{/if}
</fieldset>
