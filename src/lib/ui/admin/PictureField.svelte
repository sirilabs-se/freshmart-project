<script lang="ts">
	// Choosing, seeing and removing a picture in an admin form.
	import { pictureLimits } from '#lib/domain/product-form.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { smallPicture } from '#lib/ui/picture.ts';

	type Props = {
		/** The picture that is saved. */
		current: string | null;
		removable: boolean;
		/** What the server said about the last file. */
		error?: string;
		/** Shown when there is no picture and one is expected. */
		missing?: string;
		dirty?: boolean;
	};

	let { current, removable, error, missing, dirty = $bindable(false) }: Props = $props();

	/** The chosen file as it looks, before it is saved. */
	let chosen = $state<string | null>(null);
	let tooBig = $state(false);
	let remove = $state(false);
	$effect(() => {
		dirty = !!chosen || remove;
	});

	function choose(input: HTMLInputElement) {
		if (chosen) URL.revokeObjectURL(chosen);
		const file = input.files?.[0];
		tooBig = !!file && file.size > pictureLimits.bytes;
		// Not sent: the server would refuse the whole request.
		if (tooBig) input.value = '';
		chosen = file && !tooBig ? URL.createObjectURL(file) : null;
	}
</script>

<fieldset class="card grid min-w-0 gap-3 p-4">
	<legend class="float-left w-full text-lg font-bold">{m.admin_product_picture()}</legend>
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
		<label for="picture" class="label">
			{current ? m.admin_product_picture_replace() : m.admin_product_picture_choose()}
		</label>
		<input
			id="picture"
			type="file"
			name="picture"
			accept="image/jpeg,image/png,image/webp"
			class="min-h-11 w-full min-w-0 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-control file:bg-white file:px-4 file:font-semibold file:text-brand-800"
			aria-invalid={error || tooBig ? 'true' : undefined}
			aria-describedby="picture-hint{error || tooBig ? ' picture-error' : ''}"
			onchange={(event) => choose(event.currentTarget)}
		/>
		<p id="picture-hint" class="mt-1.5 text-sm text-muted">{m.admin_product_picture_hint()}</p>
		{#if tooBig}
			<p id="picture-error" class="error" role="alert">
				{m.admin_product_error_picture_too_big()}
			</p>
		{:else if error}
			<p id="picture-error" class="error">{error}</p>
		{/if}
	</div>
	{#if current && removable}
		<label class="flex min-h-11 items-center gap-3">
			<input type="checkbox" name="removePicture" class="size-5 shrink-0" bind:checked={remove} />
			{m.admin_product_picture_remove()}
		</label>
	{/if}
</fieldset>
