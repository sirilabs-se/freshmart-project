# Implementation plan

This is the overview: all tasks, in build order, one pull request each. When a task is next, its brief becomes a GitHub issue, and progress is tracked there ([workflow](agents/WORKFLOW.md)). A task is done when its "Done when" is true, the tests cover it and CI is green.

## Milestone 0: Foundation
- **0.1 Project.** SvelteKit 3, TypeScript, Tailwind 4, ESLint, Prettier, folder structure, `#lib` imports, commit hook, translations with Paraglide (`sv`, `en`).
  Done when: the app starts, builds and type-checks; the README says how. Confirm that Drizzle Kit and Paraglide work with TypeScript 7 and SvelteKit 3; if not, use TypeScript 6 and record it.
- **0.2 Database.** Docker Compose with PostgreSQL 18, Drizzle, migrations, the three database roles.
  Done when: one command creates a working database from nothing.
- **0.3 Tests and CI.** Vitest, integration tests on a real database, Playwright, architecture checks, `npm run verify`, GitHub Actions.
  Done when: a failing test of any kind stops a pull request, and breaking each architecture rule on purpose makes `verify` fail.
- **0.4 Design system.** Tokens and component classes in `src/lib/ui/theme.css`; Button, Field, Dialog, Panel, Toast, Icon, EmptyState.
  Done when: a `/dev/components` page (not in production) matches the designs.

## Milestone 1: Stores
- **1.1 Tenant tables.** The platform tables `tenants` and `tenant_domains` (`vat_rates` comes in 2.1, `rate_limits` in 3.2, `platform_admins` and `platform_sessions` in 7.1), `tenant_settings`, `branches`, `delivery_areas`, policies, `withTenant()`. (TEN-3, TEN-6)
  Done when: the isolation tests pass for read, insert, update and delete, with no store set as well; the catalogue test finds any table without policies.
- **1.2 Hostnames.** Store lookup, platform split, main-domain redirect, closed page, plain 404. (TEN-2, TEN-5, TEN-7)
  Done when: `/platform` gives 404 on a store hostname, and an unknown hostname names no brand.
- **1.3 Sample stores.** A repeatable seed command with two stores: settings, brand colours, one branch and delivery areas each. No products yet.
  Done when: `freshmart.localhost` and the second store's address each answer with their own store name on a plain page.

## Milestone 2: Browsing
- **2.1 Rules.** Prices, 30-day price, comparison price, totals, VAT, cash rounding, in `domain/`. (CAT-5, CRT-2)
  Done when: tests cover offers that start, end and overlap, gradual price cuts, rounding remainders and VAT rate changes.
- **2.2 Catalogue tables, service and sample products.** The seed gives store 1 the products in `design/assets/data.js`, with sample ingredients and allergens added, and store 2 a few others. (CAT-1 to CAT-6)
  Done when: the service returns each store only its own products, and the seed can run twice without duplicates.
- **2.3 Theme and layout.** Header, menu, footer, colours from settings, template registry, language. (BRA-1 to BRA-3)
  Done when: the two sample stores run side by side and look different with no change in code, and nothing flashes in the wrong colour on load.
- **2.3b Content pages.** `content_pages` and its five public pages, with sample texts, and their footer links.
  Done when: every footer link leads to a page, in each sample store.
- **2.4 Home and category pages,** with filters in the address. Left for later: the first-order block (4.2), sorting by popularity (4.3; sort by name until then) and "Order again" (4.6).
  Done when: they work without JavaScript.
- **2.4b Search,** `/search` and suggestions.
  Done when: search works without JavaScript; suggestions need it.
- **2.5 Product page,** with allergens, structured data and share image. (CAT-4 to CAT-6)
  Done when: every fact in CAT-4 is shown, an unavailable product cannot be added, an unknown address gives the store's 404, and a structured-data test passes.

## Milestone 3: Accounts
- **3.1 Outbox.** `notifications`, worker, email sender, and `/dev/messages`, which shows messages in development instead of sending them.
  Done when: a failing provider leads to retries, and a rolled-back transaction sends nothing.
- **3.2 Sign-in.** Accounts, sessions, register, confirm, sign in, sign out, rate limits. (ACC-1, TEN-4)
  Done when: a cookie from store A gives no access in store B, and answers do not reveal whether an email exists.
- **3.3 Forgotten password.** (ACC-2)
  Done when: a link works once, for 1 hour, and ends other sessions.
- **3.4 Profile and addresses.** (ACC-3, ACC-4)
  Done when: there is always exactly one default address while any exist, a new password ends other sessions, deleting needs the password, and staff cannot delete themselves.

## Milestone 4: Ordering
- **4.1 Cart.** Guest and account carts, merging, cart page and drawer. (CRT-1, CRT-2)
  Done when: a guest cart survives a closed browser, signing in adds it to the account's cart without going over 99, and an unavailable product is marked and blocks checkout.
- **4.2 Promo codes,** and the first-order block on the home page. (CRT-3)
  Done when: each refusal has its own message (unknown, expired, sign in first, not a first order). The check for earlier orders is a function that 4.3 completes.
- **4.3 Placing an order.** Service with checks, saved copies, numbering, idempotency. Also sorting by popularity, and keeping orders when an account is deleted. (ORD-1 to ORD-5, ACC-4)
  Done when: tests cover a changed price, a product that ran out, a postcode outside the area, a double click, two orders at the same moment, and a first-order code used after an earlier guest order with the same email.
- **4.4 Checkout and confirmation pages,** and the private order link. (PAY-1, ORD-6)
  Done when: a guest can order in a browser test with and without JavaScript, a changed price must be confirmed again, and a wrong or expired link shows nothing about the order.
- **4.4b "Deliver to" in the header.** For signed-in customers: the default address in the header, changed or added from any shop page. (ACC-3)
  Done when: it works by keyboard and at 360 px, without JavaScript it leads to the addresses, and the checkout starts with the same address and follows a change.
- **4.5 SMS.** Swappable sender with `preview`, `none` and `mac`, phone numbers to `+46`, limits. (ORD-6)
  Done when: an order's text shows on `/dev/messages`; `mac` sends only to `SMS_TEST_RECIPIENTS` and is refused in production. The owner tries `mac` once by hand.
- **4.6 My orders.** List, details, cancel (also from the private link), order again, also on the home page. (ORD-7 to ORD-9)
  Done when: a cancel and a "packed" at the same moment give one winner and a clear message.
- **4.7 Clean-up job.** (QUA-6)
  Done when: tests with a set clock prove each period in the data model, staff accounts are never deleted, a warned customer who signs in is kept, and running it twice changes nothing more.

## Milestone 5: Handling orders
- **5.1 Admin layout and access.** The seed adds an owner and a staff member to each store, because invites come in 6.5 and 7.2.
  Done when: a customer gets no access, on pages or form actions.
- **5.2 Order list and order page.** (ADM-1)
  Done when: staff move a new order to out for delivery, or cancel it, and two people acting at once cannot overwrite each other.
- **5.2b Lowering quantities and packing slip.** (ADM-2)
  Done when: lowering a quantity can never raise the total.
- **5.3 Deliveries and payment.** (ADM-3, PAY-2 to PAY-5)
  Done when: the browser test goes from a guest order to delivered and paid on a phone-sized screen, and an order placed before a VAT change and delivered after it gets the new rate with the same total.
- **5.3b Receipt.** (PAY-6)
  Done when: a delivered order sends one receipt by email, the same receipt can be printed from the customer's order page, its VAT lines add up to the total, and an order that is not delivered has none.

**First demo:** after milestone 5 a full order works from start to end.

## Milestone 6: Running a store
- **6.1 Products and prices.** (ADM-4)
  Done when: price history is right after a new price, a planned offer, an edited offer, an offer ended early and one that is removed before it starts; two people saving at once leave no overlap; a product without allergen data cannot be published.
- **6.1b Pictures.** (ADM-4)
  Done when: a picture can be uploaded, replaced and removed, an SVG or a file that is not an image is refused, one store cannot use another's picture, and a product cannot be published without one.
- **6.2 Categories and promo codes.** (ADM-4, ADM-5)
  Done when: a category with products cannot be deleted, a used code can only be turned off, and changes show in the shop at once.
- **6.3 CSV import.** (ADM-4)
  Done when: the preview saves nothing, faulty rows are named and skipped, importing the same file twice changes nothing, å, ä and ö survive, and price changes write price history.
- **6.4 Settings: brand, delivery, store.** (ADM-5, BRA-1, BRA-3)
  Done when: each setting shows in the shop after saving, unreadable colours are refused, and an SVG or a file that is not an image is rejected.
- **6.5 Staff.** (ADM-6)
  Done when: a removed person loses access at once, their name stays in the order history, they can still sign in as a customer and be invited again, and the last owner cannot be removed. Inviting an existing customer keeps their orders, gives no access before acceptance, and makes the old password stop working.
- **6.6 Editing content pages.** (ADM-7)
  Done when: HTML and scripts in the text are shown as text, and a page missing in one language falls back to the store's language.

## Milestone 7: Platform admin
- **7.1 Sign-in and store list,** command for the first admin.
  Done when: a store owner's account gives no access here, and sign-in is rate limited.
- **7.2 New store and invite.** (TEN-1)
  Done when: a new store can be filled and take an order without touching the database.
- **7.3 Domains and suspension.** (TEN-2, TEN-7)
  Done when: an unchecked domain gets no certificate approval, a domain cannot belong to two stores, and a suspended store shows only the closed page, its admin included.

## Milestone 8: Shopping lists
- **8.1 Lists and saved products.** (LST-1, LST-2)
  Done when: a whole list goes into the cart without products that are unavailable, which are named, and archived products disappear from lists without errors.

## Milestone 9: Launch
- **9.1 Swedish.** All texts, emails and SMS. (QUA-5)
  Done when: a check finds no text missing in either language, and a Swedish speaker has read everything.
- **9.2 Hosting.** After ADR 7 is decided: containers, Caddy, on-demand certificates, email provider, error tracking, uptime check.
  Done when: a release and a rollback have been done by the written steps, a new domain gets HTTPS by itself, and a stopped app raises an alarm.
- **9.3 SMS at launch.** Paid provider with the store's name as sender, or `none`. (ORD-6, open question 5)
  Done when: a real order sends one text with the store's name, or checkout no longer mentions SMS.
- **9.4 Backups.** (QUA-4)
  Done when: a restore on an empty server has worked and is written down.
- **9.5 Quality check.** Accessibility, speed, security review. (QUA-1 to QUA-3)
  Done when: the main flows work with keyboard and screen reader, automated accessibility checks pass, QUA-3 is measured, and no serious security finding is open.
- **9.6 Legal.**
  Done when: every point marked † in the requirements and data model is answered in writing, and the documents and code follow the answers. This includes whether our stores need a withdrawal function (requirements, "Withdrawal").

## Review checklist

1. Does it do what the task and requirement ids say?
2. Can one store reach another's data? Do new tables have both policies and a tenant in every key?
3. Is every change checked for role and input on the server?
4. Is money in öre, and worked out only in `domain/`?
5. What happens with two requests at once, or a repeat?
6. Do tests fail if the rule is broken?
7. Does it work with a keyboard, on a phone, and with long texts?
8. Is there personal data in logs, or a brand name in the code?
9. Could `ui/` and `templates/` be replaced without touching this logic?
10. Is there Svelte 4 or SvelteKit 2 syntax, unused code, or a dependency nobody approved?
11. Is there AI attribution in code, documents or commit messages?
12. Do the documents still match the code?
