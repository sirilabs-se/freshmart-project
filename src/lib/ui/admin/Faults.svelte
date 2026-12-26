<script lang="ts">
	// Why a form saved nothing: read out, with links to the fields.
	import { m } from '#lib/paraglide/messages.js';

	type Props = { faults: { field: string; text: string }[] };

	let { faults }: Props = $props();
</script>

{#if faults.length}
	<div role="alert" class="card mt-2 p-4">
		<p class="font-semibold">{m.admin_product_not_saved()}</p>
		<ul class="mt-1 list-disc pl-5">
			{#each faults as fault (fault.text)}
				<li><a href="#{fault.field}" class="link">{fault.text}</a></li>
			{/each}
		</ul>
	</div>
{/if}
