---
paths:
  - "**/*.svelte"
  - "**/*.svelte.ts"
---

# Svelte

- Use Svelte 5 syntax only: runes (`$state`, `$derived`, `$effect`, `$props`), event attributes (`onclick`) and snippets (`{#snippet}` / `{@render}`).
- Never use Svelte 4 syntax: `export let`, `$:`, `on:click`, slots or `createEventDispatcher`.
- Do not rely on memory for Svelte or SvelteKit APIs. SvelteKit 3 is new: check the official docs, through the Svelte MCP server if it is available, and the list in `docs/architecture.md`.
- Components only show things: data comes in through props, actions go out through forms or callback props.
