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
| Language | TypeScript 6.0, `strict` (see below) |
| App | Svelte 5.63 (runes), SvelteKit 3.7, `adapter-node` 6 |
| Build | Vite 8 |
| Styles | Tailwind CSS 4.3 |
| Database | PostgreSQL 18, Drizzle ORM 0.45, `pg` 8 driver |
| Validation | Zod 4 |
| Markdown | `markdown-it` 15 |
| Email | `nodemailer` 11 or later, for SMTP; addresses are given as `{ name, address }`, never as one text |
| Passwords | Argon2id, `@node-rs/argon2` |
| Images | `sharp`, S3-compatible storage; a local folder in development |
| CSV | `csv-parse` 7, for the product import |
| Translations | Paraglide 3 |
| Tests | Vitest 5, Playwright 1.66 (Chromium) |
| Architecture checks | `dependency-cruiser` 18 |

**Why TypeScript 6, not 7:** `typescript-eslint` 8.77, the latest, supports only TypeScript below 6.1, so `npm install` fails with TypeScript 7. Drizzle Kit and Paraglide work with either. Move to 7 when `typescript-eslint` supports it.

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
      modules/              tenancy, accounts, catalogue, ordering, lists, platform
        ordering/
          index.ts          the only file other code may import
      notifications/        outbox, worker, email and SMS senders
      storage/              image upload: `local` (a git-ignored folder) or `s3`, chosen by a setting
      jobs/                 nightly: each module's cleanUp() and the popularity count
    templates/              the registry and one folder per shop template; `classic/` is the first
    ui/                     theme.css, and shared parts: Button, Field, Dialog …
      admin/                the admin's layout, account menu and "No access"
  routes/
    (shop)/                 customer pages
    admin/                  store admin
    platform/               platform admin
  messages/                 sv.json, en.json
```

- Routes read the request, call a module and return data. They contain no SQL and no business rules.
- Module functions receive a tenant transaction. They never read the request.
- `domain/` imports nothing from `server/`.

### Modules

| Module | Owns | Uses |
| --- | --- | --- |
| `tenancy` | Stores, domains, settings, branches, delivery areas, content pages | |
| `accounts` | Accounts, sessions, tokens, addresses | `tenancy` |
| `catalogue` | Categories, products, prices, price history | `tenancy` |
| `ordering` | Carts, promo codes, orders, order events | `tenancy`, `accounts`, `catalogue` |
| `lists` | Shopping lists, saved products | `catalogue`, `ordering` |
| `platform` | Platform admins and their sessions; the list of stores; making a store | `tenancy`, `catalogue` |

`notifications/` is a shared helper: any module may add a message to the outbox.

The sample data command (`npm run db:sample`, `scripts/db/sample.ts`, with the stores and their products in `scripts/db/sample-data/`) may write to every table, because it never runs in production. It connects as `fm_platform`, refuses a database that is not on this machine, and works in one transaction. Run again, it finds each sample store by its slug and puts the sample values back, status included; it never changes `next_order_number` and leaves other stores alone. The only thing it deletes is the price history of the sample products, which it writes again so that their offers always run now.

**A new store** (`platform/new-store.ts`) is made in one transaction as `fm_platform`: `tenancy` writes the store, its settings (order prefix: the first five letters of the slug, or `S`) and its default branch (delivery fee 49 kr, no free delivery limit, no areas), `catalogue` the eight starting categories in the store's language. Both take a `PlatformTx`, where row-level security filters nothing, so every row names its store. The slug and the id of the form are unique, which decides between two sent at the same moment. Then the store lookup forgets every "not found" it remembers, so that the new address works at once, and `accounts` sends the invite as `fm_app` through `withTenant()`. If that fails, the store stays and its page sends it.

`catalogue` reads with a `TenantTx`, and takes the branch and the current moment as arguments. It gets rows with SQL and works out every price with `domain/`, in at most two queries however many products there are. The default branch comes from `tenancy`.

Two places where a loop is tempting: sorting by popularity uses a number that `ordering` hands to `catalogue` every night, and deleting an account lets the database empty `orders.account_id`.

### The look can be replaced

`src/lib/ui/` holds `theme.css` (the tokens and classes from the designs) and the shared components: `Icon`, `Button`, `IconButton`, `Field`, `Dialog`, `Panel`, `Toast` and `EmptyState`. Their own texts, such as "Close", come from the message files; all other texts are props. Shadows and dialog backdrops are worked out from `--color-brand-900`, so they follow a store's colour. `/dev/components` shows every component in each state; it and the other pages under `/dev` exist only when the setting `DEV_PAGES` is `true` (declared in `src/env.ts`).

Toasts are kept in a Svelte context set up in the root layout, never in module state, so nothing is shared between requests on the server. An open modal dialog makes the rest of the page inert, which hides the toast from screen readers; each dialog and panel therefore repeats the current message in a live region of its own. The toast stays visible above the dialog and goes by itself after 5 seconds.

**Templates.** `lib/templates/registry.ts` names each template; an unknown name gives `classic`, and a store loads only its own template's code. A template gives the layout (header, menu, footer) and the store's 404 page, and receives the plain data in `lib/templates/types.ts`. The layout of `routes/(shop)/` loads that data through the modules in one `withTenant()`.

**Colours.** `domain/brand-colours.ts` works out all `brand`, `offer`, `page` and `tile` shades from the store's two colours, adjusting them until every text reaches WCAG AA, and refuses a colour that cannot get there (the shop then uses the template's own). The `(shop)` layout writes them on `:root` in the page's `<head>`, and draws the favicon in the store's colour, unless the store has its own. `/platform` and `/dev` keep the default theme.

**Lists of products.** `/c/[category]` (also `organic` and `deals`) reads the whole collection in a fixed number of queries. `server/list-query.ts` reads the filters from the address with Zod, ignoring what is wrong, so that Zod is not sent to the browser. `domain/product-list.ts` filters and sorts by the price the customer pays now, with names compared in the store's language. Only the products shown are sent, 24 at a time (`?show=48`). The filter form is a plain `GET` form; with JavaScript each change navigates without moving the page or the focus; slider changes in a row share one step of the history. A picture's key becomes an address in `server/storage/image-url.ts`; an upload's address is `/media/…`, and the sample drawings are in `static/sample/`.

**Product page.** `/p/[slug]` reads the product and its category in a fixed number of queries; an address that is not written like a slug is a 404 without a query. The server builds the schema.org data (`server/product-meta.ts`), with every `<` escaped, and decides the sharing picture there: an SVG drawing is left out.

**Search.** `/search?q=` is the same list as a category page. `catalogue` cleans the text in one place (Zod: no control characters, at most 100 characters, 8 words used) and finds the products where every word is in the name, type or category, ignoring case, with `ILIKE` and `%`, `_` and `\` escaped. "Best match", names with a word that starts with the text first, is worked out in `domain/`. The search field in the header is a plain `GET` form; with JavaScript it also asks `/search/suggestions` for at most 2 categories and 5 products, after a pause in typing, cancelling the question before (`lib/latest-answer.ts`). The text is not logged.

**Content pages.** `/terms`, `/privacy`, `/delivery`, `/returns` and `/contact` show the store's own text, in the page's language or else the store's. `server/markdown.ts` renders it on the server, with raw HTML and images off and only safe links. A page without a text is a 404 and has no footer link; `/contact` also works from the contact details alone.

**Language.** The visitor's choice (the cookie `PARAGLIDE_LOCALE`), otherwise the store's default language. One custom Paraglide strategy does this: on the server in `hooks.server.ts`, in the browser in `hooks.client.ts`, which reads the default from `<html data-default-locale>`. Only the choice in the footer sets the cookie, through `POST /language`. Amounts are written by `domain/format-amount.ts`.

Swapping `lib/ui/` and `lib/templates/` must not require a change in server code, load functions, form actions or logic tests. The rules are in [RULES.md](agents/RULES.md).

## A request, step by step

1. `handle` in `src/hooks.server.ts` reads the hostname, ignoring upper case and a dot at the end, before the language step. In this order:
   1. `admin.PLATFORM_DOMAIN` serves only `/platform`, in English unless the browser has another choice saved; `/` redirects there, and everything else is a plain 404. Without a platform admin's session, every route under `/platform` but `/platform/login` redirects to the sign-in, decided by `event.route.id`; each load function and action also asks for the admin itself (`server/platform-access.ts`), and so do the module functions that read. All these answers are `no-store` and `noindex`.
   2. `<slug>.PLATFORM_DOMAIN`, with exactly one label before the domain, or a verified row in `tenant_domains` gives the store (`findStore()` in `tenancy`). Anything else, `PLATFORM_DOMAIN` itself included, gets a plain 404.
   3. A suspended store gets the closed page with status 503, on every address.
   4. If the store has a primary domain, its other hostnames redirect there with 308, keeping path and query. Browsers may keep the redirect for an hour (`Cache-Control: max-age=3600`).
   5. A store hostname can never reach `/platform`: a plain 404, decided by `event.route.id`.
   6. An address with a slash at the end redirects with 308 to the one without it, always on the same site. The shop's routes set `trailingSlash = 'ignore'`, so SvelteKit does not redirect before this step.
   7. `event.locals.store` gets the store's id, slug, name and default language.
2. The session cookie is looked up **inside that store**, so a cookie from one store is worthless in another.
3. `/admin` needs the role `staff` or `owner`. `handle` checks every route under it by `event.route.id`, not by path (`server/admin-access.ts`): a visitor is sent to sign in, a customer gets "No access" with status 403, and no form action runs for either. Each admin load function and form action also calls `requireStaff()` or `requireOwner()` (`server/require-account.ts`) itself; the layout only asks who is signed in, to choose between the menu and "No access". Module functions that change data check the role too (from task 5.2). The role is read from the database on every request. All `/admin` answers are `no-store` and `noindex`.

The hostname lookup is kept in memory for 60 seconds, "not found" included, for at most 1000 hostnames. A database error is never kept. So a store that is opened again, or a new domain, works within a minute.

The plain 404 and the closed page share one small template, `src/plain-page.html`, which `handle` fills in and sends itself, because `error()` in `handle` drops headers. They name no store and not the platform, have no logo or favicon, take their texts from the message files with the right `lang`, and are sent with `Cache-Control: no-store`. `src/error.html`, which SvelteKit shows when everything else fails (for example with the database down), names nobody either. The closed page is in the store's language. An unknown address inside a store is caught by `routes/(shop)/[...path]`, which shows the template's 404 page with header and footer.

Pages under `/dev` need no store and no database. When `DEV_PAGES` is on they work on `PLATFORM_DOMAIN` and every name below it, never on a store's own domain, because they hold sign-in links.

**Online test profile** (`npm run online`, `scripts/online/`, for testing only; [ADR 7](adr/0007-hosting.md) stays open). The built app runs on the owner's Mac with the database on Neon, behind a Cloudflare Quick Tunnel that lets in only listed email addresses. The tunnel's name is saved as the store's primary domain.

**Settings** are declared in `src/env.ts`. The app refuses to start without `PLATFORM_DOMAIN`, `DATABASE_APP_URL` and `DATABASE_PLATFORM_URL`, or with `EMAIL_PROVIDER=smtp` without `SMTP_URL` and `EMAIL_FROM`, and names the one missing; nor with another `SMS_PROVIDER` than `preview`, `none` or `mac`, or with `mac` outside the development server on macOS or without a right `SMS_TEST_RECIPIENTS`; the build passes without them (`building` from `$app/env`). `ORIGIN` is never set, because it would give every request the same hostname. The app reads the protocol from `X-Forwarded-Proto` (`PROTOCOL_HEADER`), sent by the proxy; SvelteKit's own check then refuses a form posted from another hostname, another store's included.

## Messages

A message is added to the outbox with `addMessage(tx, …)` from `server/notifications/`, in the caller's transaction, so it is saved only with what it is about ([ADR 6](adr/0006-notifications.md)). Each template has a name and a payload checked with Zod, and is written when it is sent, in the message's language, with the store's name and colour.

One worker runs in the app process, started from `init` in `hooks.server.ts`. Every 5 seconds it takes due messages one at a time: a short transaction with `for update skip locked` counts the attempt and sets the next one, then the message is sent outside any transaction, for at most 30 seconds. There are 5 attempts, with 1, 5, 15 and 30 minutes between them; an address the mail server refuses for good fails at once. A message can be sent twice if the app stops at the wrong moment. When the app stops, the worker takes no new message and finishes the one it is sending. Errors and logs hold a code and the message's id only.

The sender is chosen with `EMAIL_PROVIDER`: `preview` sends nothing, `smtp` uses `SMTP_URL` and `EMAIL_FROM`. Encryption is required: a server that offers no STARTTLS gets neither the password nor the email. The only exception is a server at `localhost` or `127.0.0.1`. Settings after `?` in the address are ignored. The sender name is the store's and replies go to the store's contact address. In development, `/dev/messages` shows the newest 50 messages.

A text is added with `addText(tx, …)` and sent by the same worker, which picks the sender by the message's channel. `SMS_PROVIDER` chooses it: `preview` sends nothing, `mac` runs `osascript` with the number and text as arguments and stops it after 30 seconds, and `none` adds no text. Tests set both providers to `preview`.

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

The store's name is in `tenants`, which `fm_app` may only read. It changes it through the database function `set_store_name(new_name)`, which updates the name of the current store (`app.tenant_id`) and nothing else. After the name or the language is saved, the process forgets what it kept for that store's hostnames.

`withTenant()` and the `TenantTx` type are in `src/lib/server/db/`. It uses a pool as `fm_app`, from the setting `DATABASE_APP_URL`. The same pool serves the one other way in, `readPlatform()`: a read-only transaction with no store set, for the platform tables before the store is known. Its type, `PlatformReadTx`, does not fit `TenantTx`, nor the other way round. `TenantTx` is its own type: neither the pool nor a plain Drizzle transaction fits it. The pool is not exported, and only `src/lib/server/db/` may import `pg` or `drizzle-orm/node-postgres` (tests excepted).

The schema is in `src/lib/server/db/schema/`, one file per module. `tenantPolicies()` adds both policies to a **T** table, so nobody writes them by hand. Drizzle Kit generates the policies but not the rest, so **each migration with a new T table gets these lines by hand**: `force row level security` on the table, and its rights (`fm_app`: select, insert, update and delete; `fm_platform`: the same). Exclusion constraints are added by hand too. Platform tables get their rights by hand too. The first such migration also took `connect` and `temporary` on the database away from `public`, and gave `connect` to `fm_app` and `fm_platform`.

| Database role | Used by | Access |
| --- | --- | --- |
| `fm_owner` | Migrations only | Owns the tables |
| `fm_app` | All `(shop)` and `/admin` requests | One store at a time |
| `fm_platform` | `/platform`, the notification worker, `npm run platform:admin` | All stores |

Pools as `fm_platform` are made in `db/platform-pool.ts`. The notification worker uses one itself; `/platform` goes through `withPlatform()` in `db/with-platform.ts`, which only the module `platform` may use; `tenancy` and `catalogue` may import its type alone. Its transaction type, `PlatformTx`, does not fit `TenantTx`, nor the other way round. Both rules are checked by `lint:architecture`. Only `fm_platform` has rights to `platform_admins` and `platform_sessions`.

The roles and the database are created by `scripts/db/setup.ts`, with names and passwords taken from the `DATABASE_*_URL` addresses. No role is a superuser, has `BYPASSRLS`, or may create roles or databases. `fm_app` and `fm_platform` may use the schema `public` but not create in it; each migration grants them access table by table, with no default privileges. Drizzle keeps its migration table in the schema `drizzle`, which only `fm_owner` can read.

A test reads the database catalogue. The platform tables are listed in it by name; it names every other table that has no `tenant_id` or lets it be empty, and every table with `tenant_id` that lacks forced row-level security, either policy with the exact condition, or `tenant_id` first in its unique rules (the primary key `id` excepted) and in its foreign keys to other **T** tables; its exclusion constraints must begin with `tenant_id` too. The only exception is `tenant_domains`.

Caches and file storage must also be split: cache keys and image keys start with the tenant id, and responses that depend on the hostname are never shared between hosts.

## Security

- **Passwords:** Argon2id. The rules in the design apply. Sign-in, registration and reset give the same answer whether or not the account exists.
- **Sessions:** 30 days for customers, 12 hours for staff, owners and platform admins. Staff who shop in their own store use the same account and so the same 12 hours; this is intended. Cookies are `HttpOnly`, `Secure`, `SameSite=Lax` and have no `Domain`, so they stay on one host. A password change ends all other sessions.
- **Sign-in** (module `accounts`): the hostname gives the store, then `handle` looks the session of the cookie `session` up inside that store and sets `event.locals.account` (id and role). Session and link tokens are random 32-byte values, stored as SHA-256 hashes. A customer's session with "Remember me" lasts 30 days and is extended when less than half is left; without it, and always for staff and owners, it lasts 12 hours. Every sign-in makes a new token. The link to confirm an address works once, for 24 hours; opening it changes nothing, and the password confirms it.
- **Platform admin** (module `platform`): accounts of its own, made with `npm run platform:admin`, with the same password rules. A session lasts 12 hours and is not extended; its cookie is `platform_session`. A wrong email and a wrong password give the same answer in about the same time. Limits: 10 tries for one email from one IP and 100 from one IP in 15 minutes, counted apart from every store's. A new password, set with the same command, ends the admin's sessions.
- **Forgotten password:** a reset link works once, for 1 hour, and only an account with a password gets one; a newer link stops the older. Choosing the new password locks the account, changes the password, ends all its sessions, confirms an unconfirmed address (the link proves it), stops its other links and clears its count of wrong passwords from that IP. It signs nobody in. Sign-in makes a session only if the account still has the password it checked.
- **The account pages** (`/account/…`) send `noindex` and `Cache-Control: no-store`. Every load function and every action asks for the session itself, because a check in a layout does not protect an action. They act only on the account of the session, never on one the request names, and another account's address is not found.
- **Changing the password** needs the current one, within the limits for wrong passwords. It keeps this session, ends all others and stops reset links. **Deleting an account** needs the password too, and reads the role in the same transaction: only customers can.
- **Invites** (`/invite`): a link for 7 days that works once; a new one stops the older. Nothing changes until it is accepted: then role, name and password are set, and every other link and session of the account ends. At most 3 an hour per address and 20 per store. The page has the headers of the other pages behind an email link.
- **First owner:** platform admin invites an owner only while the store has none. Every earlier invite stops, whoever it went to. Sending and accepting such an invite wait for each other on one lock of the store, so an owner and a working link to someone else never exist together. Same email, lifetime, limits and page as a staff invite; the link is to the store's address.
- **Roles:** changing or removing one locks both accounts in the order of their ids and checks that the one who asks is still an owner, so there is always an owner.
- **Lock order:** whatever writes to an account and its sessions, links or addresses locks the account first, so that two requests cannot wait for each other.
- **Guest carts** (module `ordering`): the cookie `cart` holds a random 32-byte token and the database its SHA-256 hash. It is set only when a product is added, is like the session cookie, and lasts 30 days from the last change; an older cart is not shown even before the clean-up job has run. Signing out clears it, and the account's cart stays with the account.
- **Merging** (after signing in and after confirming an address): the guest cart is added to the account's cart, quantities summed up to 99 and new products up to 100 lines, and is deleted, in one transaction, so two requests add it once. The routes call it, because `accounts` must not import `ordering`. If it fails, the sign-in still works and the guest cart is added at the next cart change.
- **Cart changes** go to `/cart/data`: a plain form, which comes back to the same page, or JSON for the script. The browser sends them one at a time and never puts an older cart over a newer one (`lib/cart-sync.ts`): a read is stamped before it is made, and a change after it. After Back or Forward it reads the cart again. Every change locks the cart first; an account's cart locks the account before it. Adding and removing a promo code are cart changes too; without JavaScript a short-lived cookie (`code_note`) carries the answer and what was typed back to the field. A merged cart keeps the account's code, or takes the guest's. `ordering` gets `withTenant()`, the default branch, the account lock, the account's email and the check for an earlier order handed in, so that its tests run without the app.
- **Placing an order** (`ordering`, one transaction): the account is locked, a guest cart left behind is merged, and the cart is locked. Then the key is looked up: a key that has made an order gives that order again. The products are read once, and the same values are compared with what the customer saw and saved. Anything else than a placed order writes nothing (a merge stays, as after a cart change). Last come the count against the limits and `nextOrderNumber()`, which makes the store's other orders wait. The confirmation email is added to the outbox in the same transaction, with a copy of what it says, and so is the text message, after the count against the text limits: no order without its email, and neither message twice for one order. A signed-in customer who ticked the box also gets the address saved there, after the order is added, by `saveAddress()` of `accounts`: an address at the same place is not added again, and a full account keeps what it has. The order of locks is therefore account, cart, the limits of orders, settings, the limits of texts.
- **Staff steps** (`ordering/staff.ts`): every function takes a `TenantTx` and who acts, and refuses a customer. A step locks the order's row, compares the newest event with the one the page showed, asks `canBecome()` and writes the event with a copy of the staff member's name. The same step sent twice is done once. Lowering quantities is such a step, for new and packed orders: `domain/reduced-order.ts` says what may be lowered and works out the sums and VAT lines, and the email is added in the same transaction. The page asks `?/review` what would change before `?/quantities` saves it. The order list asks `/admin/orders/arrivals` every 30 seconds how many new orders came after the newest it covers; orders are added while the store's order number is held, so their ids are in the order they become visible.
- **Cancelling** (`ordering`, one transaction): the order's row is found by the account and number, or by the link's token within its 90 days, and locked. `canBecome()` in `domain/` says which step may follow which, for customers and staff, so whatever moves an order on must lock the same row and ask it. An order that is cancelled already is left alone; else it gets the status, the event `cancelled` (actor: its owner when signed in, otherwise null) and the email in the outbox, so no order is cancelled without it.
- **Order again** is one cart change under the account's and the cart's locks, sent to `/cart/data`, or without JavaScript to the cart page's action. It adds what was first ordered at today's prices, within 99 of a product and 100 lines, and answers how many it added, which products cannot be bought and whether a limit stopped some. The order is read by account and number.
- **The checkout page** shows one cart and sends it back as what was seen. Every answer lists how the cart differs from that (`changesSince()` in `domain/`), so a new price is never shown without being listed. The script asks about a postcode with `POST /checkout/area`, so that it is in no address. A tab that has ordered tells the others to read the cart again.
- **Rate limits**, counted in the `rate_limits` table so that a normal restart does not reset them, in a transaction of their own. All of them are in `lib/server/rate-limits.ts`. Per store: wrong passwords and links, 10 per account and IP and 100 per IP in 15 minutes; emails, 3 per address and 10 per IP in an hour; new guest carts, 100 per IP in an hour; refused promo codes, 20 per IP in 15 minutes; orders that are placed, 20 per IP and 5 per phone number in an hour, counted in the order's own transaction, so that a refused or repeated order is not counted; texts, 5 per phone number and 200 per store in 24 hours, counted in the same transaction, where a full limit leaves out the text and not the order. SMS is sent only to Swedish mobile numbers. This guards against SMS costs from abuse.
- **Uploads:** JPEG, PNG and WebP up to 10 MB and 50 megapixels, checked and re-encoded with `sharp`: turned the right way up, without metadata, as WebP about 400 and 1200 px wide, never enlarged. The original is not kept. No SVG and no animations. A logo or a favicon is at most 5 MB; a favicon is kept as square PNGs of 32, 180 and 192 px.
  - `server/storage/` saves, reads, deletes and lists files. Now only `local`, the folder in `STORAGE_DIR`; `s3` comes with hosting (9.2). A key starts with the store's id, and the address does not show it: `/media/…` takes the store from the hostname and may be cached for a year, because each upload gets a new name.
  - The file is saved before the row. The nightly job deletes pictures over a day old that no row uses.
  - `adapter-node` has one size limit, `BODY_SIZE_LIMIT=11M`. `server/body-limit.ts` keeps every route without uploads at 512 KB.
- **Store input in pages:** colours must match `#rrggbb` before they reach CSS. Markdown is rendered with raw HTML turned off.
- **Client address:** the limits use `getClientAddress()`. Behind the proxy, `ADDRESS_HEADER=x-forwarded-for` and `XFF_DEPTH=1` MUST be set (task 9.2), or every visitor has the proxy's address and shares one limit.
- **Headers:** Content Security Policy through SvelteKit, HSTS, `frame-ancestors 'none'`.
- **The nightly job** (`lib/server/jobs/`) is started from `init`, once per process. A minute apart it asks whether the latest 03:00 in Stockholm has had its run, and takes it with one statement on `job_runs`, so two processes give one run and a missed night is made up after a start. A run that has not finished after an hour was cut off and is taken again. It goes through all stores as `fm_app`: for each, one transaction with every `cleanUp()`, accounts first (the account is locked before what belongs to it), then one per branch for popularity. A store that fails is left as it was and logged by id and error code, and the others go on. When the app stops, it takes no new store. The only writes outside a store are `job_runs` and old `rate_limits` rows (`lib/server/db/job-runs.ts`), and ended platform sessions, which the module `platform` deletes. `npm run job:nightly` runs it once on a local database.
- **Order links** (`/o/[token]`) hold the token made from the checkout's key, and only its hash is stored. They work for 90 days from when the order was placed. The page sends `noindex`, `Cache-Control: no-store` and `Referrer-Policy: strict-origin`, also when the answer is "not found" (`handle` sets them); `no-referrer` would break the cancel form, as below.
- **The pages behind an email link** (`/verify-email`, `/reset-password`) hold a token and a form. They send `noindex` and `Referrer-Policy: strict-origin`, which never gives away more than the store's address. `no-referrer` would make a form posted without JavaScript carry `Origin: null`, which SvelteKit refuses; the same holds for any later page with a token and a form.
- **Logs** hold ids, never names, emails, phones, addresses or tokens. An error nobody expected is written by `handleError` as the method, the route id, the error code, PostgreSQL's reason and the stack frames. Never an error's message, a query's parameters, the address with its query string, or PostgreSQL's `detail`.

## Tests

| Kind | Covers |
| --- | --- |
| Unit | Everything in `domain/` |
| Integration, on a real PostgreSQL as `fm_app` | Modules, and that store A cannot read, change or point to store B's rows |
| Browser | Browse and order as guest; register and order; pack, deliver and take payment; two stores side by side |

| Kind | Files | Runs with |
| --- | --- | --- |
| Unit | `*.test.ts` next to the code | `npm run test:unit`; no database |
| Integration | `*.db.test.ts` next to the code | `npm run test:db`; builds the database `freshmart_test` from nothing and runs all migrations first. Tests connect as `fm_app` or `fm_platform` (`tests/db/connections.ts`) and prepare data as `fm_platform`: with forced row-level security, `fm_owner` cannot write store data. `freshmart` is never touched, and any host other than `localhost` or `127.0.0.1` is refused |
| Browser | `tests/browser/*.spec.ts` | `npm run test:browser`; Playwright with Chromium against the built app (`node build`), on `freshmart_test` built from nothing first. Each file adds its own stores as `fm_platform`. Store hostnames are `<slug>.localhost`; own domains are reached by a plain HTTP request with a `Host` header (`tests/browser/http.ts`) |

Every pull request runs the checks of `npm run verify` (type check, lint, architecture checks and all tests) and a build in GitHub Actions (`.github/workflows/ci.yml`). They run as two jobs at the same time, each with its own database: `checks` has all but the browser tests, and `browser` has those, with four workers. A third job, `verify`, fails unless both succeeded; a branch rule on `main` requires it before a merge. A check added to `npm run verify` must be added to one of the two jobs too.

The architecture checks (`npm run lint:architecture`) are `dependency-cruiser` rules in `.dependency-cruiser.js` and `scripts/check-colours.ts`:

- importing a module only through its `index.ts`, and no import loops
- `domain/` and logic tests importing no `.svelte` file, `ui/` or `templates/`
- `domain/` importing nothing from `server/`
- no fixed colours (hex, `rgb()`, `hsl()`, `oklch()` and the like) in `.svelte`, `.css`, `.ts` and `.html` files under `src/`, except in `theme.css`, `domain/brand-colours.ts` (works out a store's shades), folders named `sample-data/` and tests. Named colours such as `red` are not detected. Tailwind's own palette classes such as `text-red-500` do nothing, because `theme.css` turns off Tailwind's colours (`--color-*: initial`)

Each check is proven once by breaking its rule on purpose. `#lib/` imports and imports inside `.svelte` files are followed; the generated `src/lib/paraglide/` is left out.

## Coding rules

- Name things after the business: `placeOrder`, `cancelOrder`.
- Keep the design's class names and tokens. Move the CSS from `design/assets/theme.js` into `src/lib/ui/theme.css`.
- Forms work without JavaScript, then get `use:enhance`.
- Every text a person reads comes from the message files.
- Change the schema only through generated, committed migrations. A released migration is never edited.
- Add a dependency only when it saves real work, and say why in the pull request.
