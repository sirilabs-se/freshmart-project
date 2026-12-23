# Data model

PostgreSQL 18. This describes the tables; the Drizzle schema in the code is the exact source once it exists.

## Conventions

- Primary keys are `uuid` with the default `uuidv7()`.
- Every table marked **T** has `tenant_id uuid not null`, row-level security, and `unique (tenant_id, id)`.
- Foreign keys between **T** tables include the tenant: `foreign key (tenant_id, product_id) references products (tenant_id, id)`. A row can then never point into another store.
- Unique rules and indexes on **T** tables start with `tenant_id`.
- Money is an integer in öre, in columns ending `_ore`. Prices include VAT.
- Times are `timestamptz`. The shop's time zone is Europe/Stockholm.
- Emails are stored trimmed and in lower case. Phones are stored as `+46…`.
- Tokens (sessions, email links, order links) are random 32-byte values. Only their SHA-256 hash is stored.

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
  branches ||--o{ orders : receives
  accounts |o--o{ orders : places
  orders ||--o{ order_items : has
  orders ||--o{ order_events : logs
```

### Platform (no tenant)

| Table | Main columns |
| --- | --- |
| `tenants` | `slug` unique, `name`, `status` (`active`, `suspended`) |
| `tenant_domains` | `tenant_id`, `hostname` unique, `is_primary`, `verified_at` |
| `platform_admins` | `email` unique, `password_hash` |
| `platform_sessions` | `admin_id`, `token_hash`, `expires_at` |
| `vat_rates` | `vat_class` (`food`, `standard`), `percent`, `valid_from`, `valid_to` |

The app role may only read `tenants`, `tenant_domains` and `vat_rates`, and has no access to the two admin tables. Anything private about a store goes in `tenant_settings`.

### Store

| Table (all **T**) | Main columns |
| --- | --- |
| `tenant_settings` | One row per store. `template`, `tagline`, `logo_key`, `favicon_key`, `brand_color`, `accent_color`, `default_locale`, `order_prefix`, `next_order_number`, contact details, social links |
| `content_pages` | `slug` (`terms`, `privacy`, `delivery`, `returns`, `contact`), `locale`, `body` (Markdown) |
| `branches` | `name`, `is_default` (one per store), `delivery_fee_ore`, `free_delivery_from_ore`, `delivery_text`, `opening_hours` |
| `delivery_areas` | `branch_id`, `postcode_prefix` (2 to 5 digits) |

### Accounts

| Table (all **T**) | Main columns |
| --- | --- |
| `accounts` | `email`, `password_hash` (null until an invite is accepted), `role` (`customer`, `staff`, `owner`), names, `phone`, `email_verified_at`. Unique `(tenant_id, email)` |
| `sessions` | `account_id`, `token_hash`, `expires_at` |
| `account_tokens` | `account_id`, `purpose` (`verify_email`, `reset_password`, `invite`), `token_hash`, `expires_at`, `used_at` |
| `addresses` | `account_id`, `label`, `street`, `details`, `postcode`, `city`, `is_default` (one per account) |
| `lists`, `list_items` | `account_id`, `name`; `product_id` unique per list |
| `saved_products` | `account_id`, `product_id` |

### Catalogue

| Table (all **T**) | Main columns |
| --- | --- |
| `categories` | `slug` unique per store, `name`, `intro`, `sort_order`, `image_key` |
| `products` | `slug` unique per store, `category_id`, `name`, `type`, `description`, `storage`, `ingredients`, `allergens`, `origin_country`, `is_organic`, `is_featured`, `net_quantity`, `net_unit` (`g`, `ml`, `piece`), `vat_class`, `image_key`, `status` (`draft`, `active`, `archived`) |
| `branch_products` | `branch_id`, `product_id`, `price_ore`, `offer_price_ore`, `offer_from`, `offer_to`, `is_available`, `popularity` (units ordered in 30 days, updated nightly). Unique `(tenant_id, branch_id, product_id)` |
| `price_history` | `branch_product_id`, `price_ore`, `valid_from`, `valid_to`. The price that applied, offers included |
| `promo_codes` | `code` (upper case, unique per store), `percent` (1–100), `starts_at`, `ends_at`, `first_order_only`, `is_active` |

### Cart and orders

| Table (all **T**) | Main columns |
| --- | --- |
| `carts` | `branch_id`, `account_id` or `token_hash`, `promo_code_id`, `updated_at`. One cart per account and branch |
| `cart_items` | `cart_id`, `product_id`, `quantity` (1–99) |
| `orders` | `branch_id`, `account_id` (null for guests), `number` unique per store, `idempotency_key` unique per store, `link_token_hash`, `status`, `payment_status` (`unpaid`, `paid`), `payment_method` (`cash`, `card`), `collected_ore`, `paid_at`, `collected_by`, contact and address copy, `note`, `delivery_text`, `promo_code`, `promo_percent`, `subtotal_ore`, `discount_ore`, `delivery_fee_ore`, `total_ore`, `vat_lines` (jsonb), `locale`, `cancel_reason` |
| `order_items` | `order_id`, `product_id`, `name`, `size_text`, `unit_price_ore`, `vat_percent`, `quantity_ordered`, `quantity` |
| `order_events` | `order_id`, `type`, `actor_account_id` (null for guest or system), `data` (jsonb), `created_at`. Never changed or deleted |
| `notifications` | `channel` (`email`, `sms`), `template`, `recipient`, `payload`, `status` (`pending`, `sent`, `failed`), `attempts`, `next_attempt_at`, `last_error` |

`products` are never deleted while orders point to them: archive a product instead. Deleting an account empties `orders.account_id` through the foreign key: `on delete set null (account_id)`.

## Calculations

All of these are pure functions with unit tests, used by the cart, the checkout, the orders and the admin.

**Current price.** The offer price if today is within `offer_from`–`offer_to`, otherwise `price_ore`.

**Price before the offer.** The lowest price in `price_history` during the 30 days before the offer began. If that is not higher than the offer price, show no offer.

`price_history` is complete only if every price change writes it. Saving a price or an offer therefore writes the future rows for the offer's start and end in the same transaction.

**Comparison price.** `price / net_quantity`, shown per kg, litre or piece.

**Totals**
1. `subtotal` = sum of unit price × quantity
2. `discount` = `round(subtotal × percent / 100)`
3. `delivery` = 0 if `subtotal ≥ free_delivery_from`, otherwise the fee
4. `total = subtotal − discount + delivery`

When staff remove products, steps 1, 2 and 4 run again with the order's saved percentage. The delivery fee stays as it was, so the customer never pays more.

**VAT.** Split the discount over the VAT rates in proportion to their subtotals, giving the rounding remainder to the largest. For each rate, VAT = `round(amount × percent / (100 + percent))`. The delivery fee uses `standard` until the accountant has answered.

**Cash.** Round `total` to the nearest 100 öre.

**Order number.** In the order's transaction: `update tenant_settings set next_order_number = next_order_number + 1 … returning`. The number is the prefix plus six digits, such as `FM001236`.
