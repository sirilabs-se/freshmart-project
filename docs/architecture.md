# Architecture

One SvelteKit app and one PostgreSQL database serve every store. The hostname decides which store a request belongs to.

```mermaid
flowchart LR
  C[Customer or staff] --> P[Caddy: HTTPS for all domains]
  A[Platform admin] --> P
  P --> S[SvelteKit app, Node]
  S --> D[(PostgreSQL)]
  S --> F[(Object storage: images)]
  W[Notification worker] --> D
  W --> E[Email provider]
  W --> M[SMS sender, swappable]
```

## Stack

Versions are the latest on 23 December 2026. Pin exact versions in the lock file.

| Part | Choice |
| --- | --- |
| Runtime | Node 26 LTS |
| Language | TypeScript 7.1, `strict` |
| App | Svelte 5.63 (runes), SvelteKit 3.7, `adapter-node` 6 |
| Build | Vite 8 |
| Styles | Tailwind CSS 4.3 |
| Database | PostgreSQL 18, Drizzle ORM 0.45 |
| Validation | Zod 4 |
| Passwords | Argon2id, `@node-rs/argon2` |
| Images | `sharp`, S3-compatible storage |
| Translations | Paraglide 3 |
| Tests | Vitest 5, Playwright 1.66 |

### SvelteKit 3 differs from older examples

See the [migration guide](https://svelte.dev/docs/kit/migrating-to-sveltekit-3). The ones that matter here:

- There is no `svelte.config.js`. Options go to the `sveltekit()` plugin in `vite.config.ts`.
- `$lib` is now `#lib`, declared under `imports` in `package.json`. Imports have file extensions.
- Environment variables come from `$app/env/private` and `$app/env/public`.
- Use `$app/state`, not `$app/stores`.
- Hook types come from `@sveltejs/kit/hooks`.
- Param matchers are in `src/params.ts`.
- `error()` takes a string as its second argument.
- Do not use remote functions: they are [still experimental](https://svelte.dev/docs/kit/remote-functions). Use `load` functions and form actions.

## Code structure

```
src/
  hooks.server.ts           find the store, then the session
  params.ts
  lib/
    domain/                 pure rules: totals, VAT, prices, order status. No I/O
    server/
      db/                   schema, migrations, withTenant()
      auth/                 passwords, sessions, tokens
      services/             one file per area: catalogue, cart, orders …
      notifications/        outbox, worker, email and SMS senders
      storage/              image upload
    templates/classic/      layout and page parts of the first shop template
    components/             shared parts: Button, Field, Dialog …
  routes/
    (shop)/                 customer pages
    admin/                  store admin
    platform/               platform admin
  messages/                 sv.json, en.json
```

- Routes read the request, call a service and return data. They contain no SQL and no business rules.
- Services receive a tenant transaction. They never read the request.
- `domain/` imports nothing from `server/`.

## A request, step by step

1. `handle` reads the hostname.
   - `admin.PLATFORM_DOMAIN` serves only `/platform`.
   - `<slug>.PLATFORM_DOMAIN` or a verified row in `tenant_domains` gives the store.
   - Anything else gets a plain 404.
2. A store hostname can never reach `/platform`. A suspended store gets the "closed" page with status 503.
3. If the store has a primary domain, its other hostnames redirect to it.
4. The session cookie is looked up **inside that store**, so a cookie from one store is worthless in another.
5. `/admin` needs the role `staff` or `owner`. Check in `handle` by `event.route.id`, not by path, and again in each service that changes data.

The hostname lookup is cached in memory for 60 seconds.

## Keeping stores apart

Two layers, so that one mistake does not leak data ([ADR 1](adr/0001-shared-database-with-row-level-security.md)).

**In code:** `withTenant(tenantId, (tx) => …)` is the only way to reach store data. It opens a transaction and sets the store:

```sql
select set_config('app.tenant_id', $1, true);  -- true: only for this transaction
```

**In the database:** every **T** table has this policy:

```sql
alter table products enable row level security;
alter table products force row level security;

create policy tenant_isolation on products to fm_app
  using      (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create policy platform_access on products to fm_platform
  using (true) with check (true);
```

With no store set, no rows are visible.

| Database role | Used by | Access |
| --- | --- | --- |
| `fm_owner` | Migrations only | Owns the tables |
| `fm_app` | All `(shop)` and `/admin` requests | One store at a time |
| `fm_platform` | `/platform`, the notification worker, clean-up jobs | All stores |

A test reads the database catalogue and fails if a table with `tenant_id` lacks row-level security or either policy.

Caches and file storage must also be split: cache keys and image keys start with the tenant id, and responses that depend on the hostname are never shared between hosts.

## Security

- **Passwords:** Argon2id. The rules in the design apply. Sign-in, registration and reset give the same answer whether or not the account exists.
- **Sessions:** 30 days for customers, 12 hours for staff and platform admins. Cookies are `HttpOnly`, `Secure`, `SameSite=Lax` and have no `Domain`, so they stay on one host. A password change ends all other sessions.
- **Rate limits**, per store: sign-in and reset per account and IP; checkout per IP and phone. SMS is sent only to Swedish numbers. This guards against SMS costs from abuse.
- **Uploads:** JPEG, PNG and WebP up to 10 MB, re-encoded with `sharp`. No SVG uploads.
- **Store input in pages:** colours must match `#rrggbb` before they reach CSS. Markdown is rendered with raw HTML turned off.
- **Headers:** Content Security Policy through SvelteKit, HSTS, `frame-ancestors 'none'`.
- **Order links** hold a random token. The page sends `Referrer-Policy: no-referrer` and `noindex`.
- **Logs** hold ids, never names, emails, phones, addresses or tokens.

## Tests

| Kind | Covers |
| --- | --- |
| Unit | Everything in `domain/` |
| Integration, on a real PostgreSQL as `fm_app` | Services, and that store A cannot read, change or point to store B's rows |
| Browser | Browse and order as guest; register and order; pack, deliver and take payment; two stores side by side |

Every pull request runs lint, type check, all tests and a build.

## Coding rules

- Name things after the business: `placeOrder`, `cancelOrder`.
- Keep the design's class names and tokens. Move the CSS from `design/assets/theme.js` into `src/app.css`.
- Forms work without JavaScript, then get `use:enhance`.
- Every text a person reads comes from the message files.
- Change the schema only through generated, committed migrations. A released migration is never edited.
- Add a dependency only when it saves real work, and say why in the pull request.
