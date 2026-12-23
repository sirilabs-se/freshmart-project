# 7. Host on one EU server

Status: **proposed**. Decide before milestone 9; nothing earlier depends on it.

## Context
Low cost and data in the EU are required. Each store can have its own domain, which needs HTTPS certificates made on demand. We first spoke of managed hosting.

## Proposal
- One Hetzner server in Helsinki or Germany, running Docker Compose: Caddy, the app and PostgreSQL. A CX33 is [€8.49 a month](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/) before VAT and IPv4.
- Caddy makes certificates [on demand](https://caddyserver.com/on-demand-tls). It asks the app first, which approves only known, verified hostnames.
- Images and encrypted database backups go to object storage. Backups are nightly, kept for 30 days, and a restore is tested before launch.

## Alternative
Managed app hosting plus managed PostgreSQL. Less to look after and safer backups, but it costs more, and each store's domain must be added through the provider.

## Consequences
- We must install updates, watch the server and practise restoring.
- If the server fails, all stores are down until it is restored.
- Everything runs in containers, so moving to managed hosting later is a small job.
