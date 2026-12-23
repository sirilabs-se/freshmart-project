# 2. One SvelteKit app, split by hostname

Status: accepted, 2026-12-23

## Context
There are three interfaces: shop, store admin and platform admin. The owner chose TypeScript, Svelte 5, SvelteKit, PostgreSQL and Tailwind 4.

## Decision
- One SvelteKit 3 app with `adapter-node` holds all three.
- The shop and its admin (`/admin`) are on the store's hostname. Platform admin is on `admin.PLATFORM_DOMAIN`.
- Data flows through `load` functions and form actions. There is no separate API.

## Why not
- **Separate apps or services:** more to deploy, with no gain at this size.
- **Remote functions:** still marked experimental by SvelteKit.
- **SvelteKit 2:** version 3 is out, and starting on 2 means migrating soon.

## Consequences
- Platform routes must be blocked on store hostnames, and this is tested.
- A mobile app would need an API later. Services are kept free of request code so that one can be added.
- SvelteKit 3 is new, so many examples online are for version 2.
