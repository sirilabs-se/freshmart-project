# Data model

PostgreSQL 18. This describes the tables; the Drizzle schema in the code is the exact source once it exists.

## Conventions

- Primary keys are `uuid` with the default `uuidv7()`.
- Every table marked **T** has `tenant_id uuid not null`, forced row-level security, both policies, and `unique (tenant_id, id)`. `tenant_settings` has `tenant_id` as its key instead. `tenant_domains` also has `tenant_id`, but is not a **T** table: the hostname is looked up before the store is known.
- The database checks the rules in the tables below itself, with constraints.
- Foreign keys between **T** tables include the tenant: `foreign key (tenant_id, product_id) references products (tenant_id, id)`. A row can then never point into another store.
- Unique rules and indexes on **T** tables start with `tenant_id`.
- Money is an integer in öre, in columns ending `_ore`. Prices include VAT.
- Times are `timestamptz`. The shop's time zone is Europe/Stockholm.
- Emails are stored trimmed and in lower case. Phones are stored as `+46…`.
- Tokens (sessions, email links, order links) are random 32-byte values. Only their SHA-256 hash is stored.

## Language

Products, categories and other catalogue texts have one language: the store's `default_locale`, normally Swedish, because food information must be in Swedish. They are not translated when the customer uses the interface in English. Pages mark these texts with the right `lang`, for screen readers. Content pages do have a version per language; if one is missing, the store's language is shown.

## Tables

```mermaid
erDiagram
  tenants ||--o{ tenant_domains : has
  tenants ||--|| tenant_settings : has
  tenants ||--o{ branches : has
  tenants ||--o{ accounts : has
  tenants ||--o{ products : has
  categories ||--o{ products : groups
  branches ||--o{ branch_products : sells
  products ||--o{ branch_products : "sold as"
  branch_products ||--o{ price_history : logs
  accounts ||--o{ addresses : has
  accounts ||--o{ lists : has
  lists ||--o{ list_items : has
  branches ||--o{ carts : has
  carts ||--o{ cart_items : has
  promo_codes |o--o{ carts : "added to"
  branches ||--o{ orders : receives
  accounts |o--o{ orders : places
  orders ||--o{ order_items : has
  orders ||--o{ order_events : logs
```

### Platform (no tenant)

| Table | Main columns |
| --- | --- |
| `tenants` | `slug` unique, in lower case, valid as one hostname label, and not `admin` or `www`; `name`, `status` (`active`, `suspended`) |
| `tenant_domains` | `tenant_id`, `hostname` unique and in lower case, `is_primary` (at most one per store, and only once `verified_at` is set), `verified_at` |
| `platform_admins` | `email` unique and in lower case, `password_hash` |
| `platform_sessions` | `admin_id`, `token_hash`, `expires_at` |
| `vat_rates` | `vat_class` (`food`, `standard`), `percent` (whole number), `valid_from`, `valid_to`: dates, both included, an empty `valid_to` means until further notice. An exclusion constraint stops two rates for the same class and day. Rates change through migrations; both app roles only read them |
| `rate_limits` | `key_hash`, `window_start`, `count`. An unlogged table: it survives a normal restart, but PostgreSQL empties it after a crash, which is acceptable. The key is a hash of store, limit and IP, email or phone. A window starts at the first try and is counted before the work; a right password takes its count back |

Task 1.1 makes `tenants` and `tenant_domains`; `vat_rates` comes in 2.1, `rate_limits` in 3.2, and `platform_admins` and `platform_sessions` in 7.1.

The app role may only read `tenants`, `tenant_domains` and `vat_rates`, may read and write `rate_limits` and `job_runs`, and has no access to the two admin tables. Anything private about a store goes in `tenant_settings`.

### Store

| Table (all **T**) | Main columns |
| --- | --- |
| `tenant_settings` | One row per store, with `tenant_id` as its key. `template` (default `classic`), `tagline`, `logo_key`, `favicon_key`, `brand_color` and `accent_color` (`#rrggbb` in lower case; empty means the template's colours), `default_locale` (`sv` or `en`), `version` (raised only by the settings forms), `order_prefix` (1 to 5 capital letters), `next_order_number` (from 1). Contact details: `legal_name`, `org_number`, `contact_email`, `contact_phone`, `contact_address`. Social links: `facebook_url`, `instagram_url`, `x_url`. Contact details and social links may be empty. `legal_name` and `org_number` are there because a web shop must show who runs it † |
| `content_pages` | `slug` (`terms`, `privacy`, `delivery`, `returns`, `contact`), `locale` (`sv` or `en`), `body` (Markdown, not empty, at most 50,000 characters). Unique `(tenant_id, slug, locale)` |
| `branches` | `name`, `is_default` (at most one per store), `delivery_fee_ore` (0 or more), `free_delivery_from_ore` (0 or more; empty means delivery is never free), `delivery_text`, `opening_hours` (plain text) |
| `delivery_areas` | `branch_id`, `postcode_prefix` (2 to 5 digits, unique per branch) |

### Accounts

| Table (all **T**) | Main columns |
| --- | --- |
| `accounts` | `email`, `password_hash` (null until an invite is accepted), `role` (`customer`, `staff`, `owner`), `first_name`, `last_name`, `phone`, `email_verified_at`, `last_active_at` (updated by any signed-in visit, the first page after signing in included, at most once a day), `deletion_warned_at` (when the customer was told that the unused account will be deleted), `created_at` (moved forward when an unconfirmed account registers again). Unique `(tenant_id, email)` |
| `sessions` | `account_id`, `token_hash`, `remembered` (extended while used), `expires_at` |
| `account_tokens` | `account_id`, `purpose` (`verify_email`, `reset_password`, `invite`), `invite_role`, `token_hash`, `expires_at`, `used_at` |
| `addresses` | `account_id`, `label`, `street`, `details` (may be empty), `postcode` (five digits), `city`, `is_default` (exactly one while the account has addresses; an index allows no second). At most 20 per account. The oldest address takes over when the default is deleted |
| `lists`, `list_items` | `account_id`, `name`; `product_id` unique per list |
| `saved_products` | `account_id`, `product_id` |

### Catalogue

| Table (all **T**) | Main columns |
| --- | --- |
| `categories` | `slug` unique per store, and not `organic` or `deals` (those addresses are collections); `name`, `intro`, `sort_order`, `image_key`, `version` (raised by each save of the form; moving does not raise it). The slug is fixed once the category is saved |
| `products` | `slug` unique per store, `category_id` (required; a category with products cannot be deleted), `name`, `type`, `description`, `storage`, `ingredients`, `allergens`, `origin_country` (two capital letters, or empty), `is_organic`, `is_featured`, `is_single_ingredient` (for goods such as apples), `net_quantity` (above 0), `net_unit` (`g`, `ml`, `piece`), `vat_class`, `image_key`, `status` (`draft`, `active`, `archived`), `version` (raised by each save of the admin form or the status, so that an older form saves nothing; the availability switch does not raise it). An `image_key` that starts with `sample/` is a drawing of the sample stores, and any other is an upload, `<store id>/<name>`, with a file of each width in storage; a product without a key gets a placeholder |
| `branch_products` | `branch_id`, `product_id`, `price_ore` (above 0), `offer_price_ore` (above 0), `offer_from`, `offer_to` (dates; the three offer columns are all filled in or all empty, and an offer does not end before it starts), `is_available`, `popularity` (units ordered in 30 days, updated nightly). Unique `(tenant_id, branch_id, product_id)` |
| `price_history` | `branch_product_id`, `price_ore` (above 0), `valid_from`, `valid_to` (empty: until further notice; otherwise after `valid_from`). The price that applied, offers included. An exclusion constraint on `tenant_id`, `branch_product_id` and the period stops overlaps |
| `promo_codes` | `code` (3–30 of A–Z, Å, Ä, Ö, 0–9 and hyphen, stored in upper case, unique per store), `percent` (1–100), `starts_at`, `ends_at` (after `starts_at`; both may be empty), `first_order_only`, `is_active`, `version`. Once an order has used a code, it can only be turned off and on. Placing an order locks the cart and then the code, so that changing or deleting the code waits. A code works from `starts_at` until just before `ends_at` |

Slugs are lower case letters, digits and single hyphens.

**Allergens** are a list of the 14 in EU regulation 1169/2011, stored as short codes: `gluten`, `crustaceans`, `eggs`, `fish`, `peanuts`, `soy`, `milk`, `nuts`, `celery`, `mustard`, `sesame`, `sulphites`, `lupin`, `molluscs`. Empty (`null`) means not stated; an empty list means "contains no listed allergens".

**Ingredients.** EU regulation 1169/2011, article 21, says that allergens must stand out in the list of ingredients. Staff write them in CAPITALS there (`WHEAT flour`, `VETEMJÖL`), and the shop shows the text as written.

**Active products.** An `active` product has a quantity with its unit. If its `vat_class` is `food`, it also has an allergen choice, and either ingredients or `is_single_ingredient`. Goods that are not food need no allergen choice. A draft may lack all of these.

The `catalogue` module returns only active products with a price in the branch, and only "Weekly deals" products that are shown as an offer.

### Cart and orders

| Table (all **T**) | Main columns |
| --- | --- |
| `carts` | `branch_id`, `account_id` or `token_hash`, never both, `updated_at`. One cart per account and branch; deleted with its account. `promo_code_id` (emptied if the code is deleted). No prices are stored |
| `cart_items` | `cart_id`, `product_id` unique per cart, `quantity` (1–99). At most 100 per cart |
| `orders` | `branch_id`, `account_id` (null for guests), `number` unique per store, `idempotency_key` (the SHA-256 hash of the checkout page's key, unique per store), `link_token_hash` (unique per store), `placed_at`, `status` (`placed`, `packed`, `out_for_delivery`, `delivered`, `cancelled`), `payment_status` (`unpaid`, `paid`; a delivered order is paid), `payment_method` (`cash`, `card`), `collected_ore`, `paid_at`, `collected_by`, `name`, `email`, `phone`, `street`, `details`, `postcode`, `city`, `note` (phone, email, details and note can be emptied later), `delivery_text`, `promo_code`, `promo_percent`, `subtotal_ore`, `discount_ore`, `delivery_fee_ore`, `total_ore`, `vat_lines` (jsonb), `seller` (jsonb, the store's legal name, organisation number, address and contact details as they were at delivery, for the receipt; empty until then, and kept as long as the order), `locale`, `cancel_reason` |
| `order_items` | `order_id`, `product_id`, `name`, `size_text`, `unit_price_ore`, `vat_class`, `vat_percent`, `quantity_ordered`, `quantity` |
| `order_events` | `order_id`, `type`, `actor_account_id` (null for guest or system), `actor_name` (a copy, for staff only), `data` (jsonb), `created_at`. Never changed, except that `actor_account_id` is emptied when the account is deleted. Deleted only together with the order |
| `notifications` | `channel` (`email`, `sms`), `template`, `recipient`, `payload`, `locale` (`sv`, `en`), `status` (`pending`, `sent`, `failed`), `attempts`, `next_attempt_at`, `last_error`, `sent_at` |

**Notifications** hold the payload a message is written from, never the finished text. A pending message has a recipient and a payload. The payload is emptied as soon as the message has failed, or was sent by a real provider (in `preview` it is kept), because it can hold a secret link. `last_error` is a code, never a text. For a failed message `next_attempt_at` is when it failed. The id is made with `uuidv7()`, so it also says when the message was added.

**Order events.** `type` is the status the order got: `placed`, `packed`, `out_for_delivery`, `delivered` or `cancelled`; or `quantities`, when staff lowered quantities, which changes no status. `data` is empty, except: for `delivered`: `{ "method", "amountOre" }`, what was paid; for `payment_corrected`, which changes no status: `{ "from": { "method", "amountOre" }, "to": { "method", "amountOre" }, "comment" }`; for `quantities`: `{ "changes": [{ "productId", "from", "to" }] }`, one entry per lowered product; and for a `cancelled` by staff: `{ "reason": … }`, one of `customer_asked`, `not_home`, `refused`, `out_of_stock` and `other`, the same as `orders.cancel_reason`. A customer's event has no `actor_name`, which is how the two are told apart. The newest event has the highest `id`; the admin sends it with each step, so that nothing is saved on top of someone else's change.

`products` are never deleted while orders point to them: archive a product instead. Deleting an account empties `orders.account_id` through the foreign key: `on delete set null (account_id)`.

The same applies to `orders.collected_by` and `order_events.actor_account_id`; the staff member's name stays in `actor_name`.

### Staff and customers share one account

One email has one account per store. `role` decides what it may do, and staff can also shop with it.

- **Invite.** The invite holds the new role; nothing changes until it is accepted. An unknown email gets a new account without a password. If the email already belongs to a customer, that account is used, and its orders, lists and addresses stay.
- **First owner.** Platform admin invites the first owner of a store; the account and the invite are as for staff. After that, owners invite others.
- **Accept.** The person always chooses a new password. That sets the role and `email_verified_at`, and ends all other sessions. So nobody can prepare an account with someone else's email and later become staff with it.
- **Remove.** The role goes back to `customer` and all sessions end. The person loses `/admin` at once, can still shop with the same email, and can be invited again. The history of what they did stays.
- **Delete.** Staff and owners cannot delete their own account; an owner removes them first. The last owner cannot be removed.

## Calculations

All of these are pure functions with unit tests in `src/lib/domain/`, used by the cart, the checkout, the orders and the admin. They get everything as arguments, the date included, and never read the clock, the database or a setting. Dates use `Temporal`, which not every browser has, so this code runs on the server only.

Amounts are whole öre, 0 or more; anything else is an error. All rounding is done by one function, with integers only, and rounds half up (the discount split is the one place that rounds down).

**Current price.** The offer price if today is within `offer_from`–`offer_to`, otherwise `price_ore`. The offer has dates, not times: both are included, and are days in Europe/Stockholm. An offer price that is not below `price_ore` is ignored.

**Price before the offer.** The lowest price that applied at any moment in the 30 days before `offer_from` began, from `price_history`. They are calendar days in Europe/Stockholm, and a period that only partly falls in them counts. If no price applied then, or it is not higher than the offer price, the customer still pays the offer price, but it is not shown as an offer.

If the offer price is lowered while the offer runs, `offer_from` stays, so the price before the first cut is shown. A new offer straight after another counts as a new one: its 30 days include the first offer's price. This never promises too much.

`price_history` is complete only if every price change writes it. Saving a price or an offer therefore also writes the future rows for the offer's start and end. When a price or offer is changed or ended early, one transaction does all of this:

1. Lock the `branch_products` row.
2. Delete the rows that have not started yet.
3. End the row that applies now, and start a new one if the price changes now.
4. Write the new future rows.

The current and future rows are worked out from the price, the offer and the current moment, without gaps or overlaps; neighbouring periods with the same price become one.

History covers only the time a product is published, so that a draft's price never counts as the price before an offer. Publishing starts it; archiving ends the row that applies now and deletes the future ones. Availability changes nothing.

Rows for the past are never changed. Periods for one product in a branch must not overlap; an exclusion constraint enforces it (it needs the `btree_gist` extension).

**Comparison price.** The current price divided by `net_quantity`, per kg, litre or piece, rounded to whole öre. The result is an amount and a unit, not a text.

**Totals**
1. `subtotal` = sum of unit price × quantity
2. `discount` = `round(subtotal × percent / 100)`
3. `delivery` = 0 if the cart is empty or `subtotal ≥ free_delivery_from`, otherwise the fee. An empty `free_delivery_from` means delivery is never free. The amount still missing for free delivery is returned too
4. `total = subtotal − discount + delivery`

When staff remove products, steps 1, 2 and 4 run again with the order's saved percentage. The delivery fee stays as it was, so the customer never pays more.

**VAT.** One line per percentage, with the amount and the VAT in it. Split the discount over the percentages in proportion to their subtotals, rounding each share down and giving what is left to the largest (the higher percentage if two are equal). Then add the delivery fee at the `standard` rate, until the accountant has answered. For each line, VAT = `round(amount × percent / (100 + percent))`. A class without a rate on the delivery date is an error, never 0%.

The rate that counts is the one on the day of delivery ([VAT Act](https://data.riksdagen.se/dokument/sfs-2023-200.text), chapter 7, section 4) †. VAT is worked out when the order is placed, and again when it is marked as delivered. Prices include VAT, so the customer pays the same; only the VAT part changes. `order_items.vat_percent` and `orders.vat_lines` are therefore final only when the order is delivered. The final receipt shows them. Online payment later changes this: for payment in advance, the day of payment counts (section 7).

**Cash.** Round `total` to the nearest 100 öre, with 50 öre up. Both the exact and the rounded amount are kept.

**Promo codes.** What a customer types is trimmed, normalised (NFC) and put in upper case. A code is refused for the first of these reasons: it is unknown, turned off or not started (all three look the same); it has expired; it is for a first order and the customer is not signed in; it is for a first order and there is an earlier one. A cart holds one code. The rules are checked again every time the cart is read: a code that no longer works stays, gives no discount and does not block the checkout.

**First order.** A "first order only" code is refused if the store has an order that was not cancelled, placed either by this account or by a guest with the same email. It is checked when the code is added and again when the order is placed. Order emails are emptied after 12 months, so after that an earlier guest order no longer counts. This is accepted.

**Placing an order.** The key is 32 random bytes that the server makes for each checkout page. Only its hash is stored, and the token of the order's private link is derived from the key with SHA-256 and a fixed label, so the same key always gives the same order and link. Name, email, phone and address follow the rules of the profile and the addresses; the name is one field of at most 161 characters. The note is at most 500 characters and may have line breaks. `order_items.size_text` is written in the order's language.

**`product_imports`** (per store): `created_at`, `rows` (the checked rows of a CSV file and their faults, jsonb) and `result` (empty until imported). Kept for 24 hours, then deleted by the nightly job.

**`job_runs`** (no store): `name`, `last_started_at`, `last_finished_at`. The nightly job writes it so that it runs once a night.

**Popularity.** `branch_products.popularity` is the units ordered in the branch in the last 30 days, cancelled orders left out. `ordering` counts them and `catalogue` saves them.

**Order number.** `ordering` calls `nextOrderNumber(tx)` in `tenancy`, inside the order's transaction. It runs `update tenant_settings set next_order_number = next_order_number + 1 … returning`. The number is the prefix plus six digits, such as `FM001236`.

## Keeping and deleting data

A nightly job deletes what is no longer needed. It goes through the stores one by one with `withTenant()`, and calls the `cleanUp(tx, now)` function of each module and of `notifications/`. No module's tables are touched from outside. Only `rate_limits` and the platform sessions are cleaned directly. The periods are our proposal †, kept in one settings file, `src/lib/domain/retention.ts`. Months and years are counted with the calendar in Stockholm time: one month before 31 March is the last day of February.

| Data | Kept |
| --- | --- |
| Guest carts | 30 days after the last change |
| Carts of signed-in customers | 12 months after the last change |
| Sessions, email links | 1 day after they expire |
| An invite that is not accepted | The link works for 7 days; its new account is deleted as an unconfirmed one |
| CSV import previews | 24 hours |
| Rate limits | 2 days after their window started (the longest window is 24 hours) |
| Accounts that never confirmed their email, including invites never accepted | 30 days |
| Customer accounts, with addresses, lists and saved products | 24 months after they were last used, or after they were confirmed if they were never used since. Signing in and any signed-in visit count as use, so active customers are never warned. An email warns after 23 months, in the store's default language; the account is deleted only when the warning is 30 days old and it has not been used since. A new unused period gives a new warning. Customers of a closed store cannot sign in, so they are neither warned nor deleted, and are warned anew when the store opens |
| Staff and owner accounts | As long as they have the role. After removal they are customer accounts, so the 24 months apply |
| Staff names in the order history | As long as the order |
| Messages in `notifications` | Recipient and content are emptied 30 days after sending or failing (content earlier, see above); the row stays for counting |
| Private order link | 90 days |
| Orders: phone, email, door code, note | Emptied 12 months after delivery or cancellation; an order that never got that far is counted from when it was placed |
| Orders: name, address, products, amounts, VAT, payment | Through the eighth calendar year after the year of delivery or cancellation (or of placing). The [Accounting Act](https://lagen.nu/1999:1078) requires bookkeeping records to be kept for seven years after the calendar year in which the financial year ends, and a financial year can end in the next calendar year. Then the order is deleted, with its lines and events |
| Backups and logs | 30 days |

Because backups last 30 days, deleted data is fully gone 30 days after the job has run. When a store closes, its data is handed over and deleted as its agreement says †.
