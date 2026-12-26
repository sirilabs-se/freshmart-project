# Status

Updated in the last pull request of each milestone, or when a decision is made. Task progress is in GitHub Issues.

**Done:**
- Milestone 0, Foundation (0.1 to 0.4): the project, the local database and its roles, tests and CI, and the design system with `/dev/components`.
- Milestone 1, Stores (1.1 to 1.3): the store tables with row-level security and `withTenant()`, the store found from the hostname with platform admin on its own hostname, and two sample stores (`npm run db:sample`).
- Milestone 2, Browsing (2.1 to 2.5): prices and VAT in `domain/`, the catalogue, the shop's template, content pages, the home and category pages, search and the product page.
- Milestone 3, Accounts (3.1 to 3.4): the outbox and its email worker, registration and sign-in with rate limits, forgotten password, and the profile with addresses and account deletion.
- Milestone 4, Ordering (4.1 to 4.7): the cart, promo codes, placing and confirming orders with email and SMS, "My orders" with cancel and order again, and the nightly clean-up job.
- Milestone 5, Orders in the admin (5.1 to 5.3b): the admin layout and access, the order list and order page, lower quantities, the packing slip, deliveries and payment, and the customer's receipt.
- Milestone 6, Catalogue and settings in the admin (6.1 to 6.6): products, pictures, categories, promo codes, CSV import, settings, staff and the content pages.

**Now:** milestone 7.

**Waiting for a decision**

| Decision | Needed before |
| --- | --- |
| A delivery text instead of time slots (assumed yes) | Task 4.4 |
| Swedish ready before launch (assumed yes) | Milestone 9 |
| One EU server or managed hosting ([ADR 7](docs/adr/0007-hosting.md)) | Milestone 9 |
| Paid SMS or email only at launch ([ADR 6](docs/adr/0006-notifications.md)) | Milestone 9 |

**Known problems:** none.
