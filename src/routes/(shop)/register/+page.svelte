<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const Register = $derived(data.template.Register);
</script>

<Register shop={data.shop} {form} offer={data.offer} />
