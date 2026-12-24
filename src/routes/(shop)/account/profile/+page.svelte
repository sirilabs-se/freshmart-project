<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const Profile = $derived(data.template.Profile);
</script>

<Profile shop={data.shop} profile={data.profile} {form} done={data.done} />
