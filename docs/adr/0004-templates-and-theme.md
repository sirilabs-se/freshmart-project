# 4. Branding through design tokens and templates

Status: accepted, 2026-12-23

## Context
There is one design now. Later, stores choose between templates and adapt them to their brand.

## Decision
- **Theme:** the design already uses tokens such as `--color-brand-800`. The owner picks a brand and an accent colour; the server works out the shades (`domain/brand-colours.ts`) and writes them as CSS variables in the page.
- **Template:** `tenant_settings.template` picks a folder under `lib/templates/`. A template holds the layout and the look of the page parts. Routes, data and rules are shared.
- The MVP has one template, `classic`, built from the current designs.

## Why not
- **A build per store:** every change would need a release for each store.
- **Free CSS from owners:** a security risk, and it breaks with each update.

## Consequences
- Templates receive the same data, so a new one needs no server work.
- No brand colour, store name or logo may be written directly in a component.
- Generated colours need a contrast check.
