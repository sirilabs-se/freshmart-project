<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** The text in pieces, so that the links in it can be clicked. */
	const pieces = (text: string) =>
		text.split(/(https?:\/\/\S+)/).map((part, index) => ({ part, link: index % 2 === 1 }));
</script>

<svelte:head>
	<title>{m.dev_messages()}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="shell space-y-6 py-8">
	<h1 class="text-3xl font-bold">{m.dev_messages()}</h1>
	<form method="POST">
		<Button type="submit">{m.dev_messages_add()}</Button>
	</form>
	{#if form?.added === false}
		<p role="alert">{m.dev_messages_no_store()}</p>
	{/if}

	{#if !data.messages.length}
		<p>{m.dev_messages_none()}</p>
	{/if}
	{#each data.messages as message (message.id)}
		<article class="min-w-0 rounded-card border border-line bg-white p-4 wrap-anywhere">
			<h2 class="font-bold">
				{message.written?.subject ??
					(message.channel === 'sms' ? m.dev_messages_text() : message.template)}
			</h2>
			<dl class="mt-2 grid grid-cols-[8rem_1fr] gap-x-3 text-sm">
				{#each [[m.dev_messages_store(), message.store], [m.dev_messages_channel(), message.channel], [m.dev_messages_recipient(), message.recipient], [m.dev_messages_status(), message.status], [m.dev_messages_attempts(), String(message.attempts)], [m.dev_messages_time(), message.addedAt], [m.dev_messages_error(), message.lastError]] as [label, value] (label)}
					{#if value}
						<dt class="text-muted">{label}</dt>
						<dd>{value}</dd>
					{/if}
				{/each}
			</dl>
			{#if message.written}
				<p class="mt-3 whitespace-pre-line">
					{#each pieces(message.written.text) as piece, index (index)}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a full address -->
						{#if piece.link}<a class="link" href={piece.part}>
								{piece.part}
							</a>{:else}{piece.part}{/if}
					{/each}
				</p>
				{#if message.written.html !== null}
					<!-- Sandboxed: nothing in a message can run or reach this page. -->
					<iframe
						title="{m.dev_messages_html()}: {message.written.subject}"
						sandbox=""
						srcdoc={message.written.html}
						class="mt-3 h-64 w-full rounded-control border border-line"
					></iframe>
				{:else}
					<p class="mt-2 text-sm text-muted">
						{m.dev_messages_text_length({ length: message.written.text.length })}
					</p>
				{/if}
			{:else}
				<p class="mt-3 text-sm text-muted">{m.dev_messages_removed()}</p>
			{/if}
		</article>
	{/each}
</main>
