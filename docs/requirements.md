# Requirements

## Goal

A platform where grocers each run their own online store. Every store has its own web address, brand, products, customers and staff. Customers never see that stores share a platform.

Market: Sweden. Currency: SEK. Payment: on delivery only.

## Roles

| Role | Can do |
| --- | --- |
| Guest | Browse, use the cart, order, follow the order through a private link |
| Customer | The same, plus account, addresses, lists and order history, in one store only |
| Staff | Handle orders and deliveries in one store |
| Owner | The same, plus products, prices, promo codes, branding, settings and staff |
| Platform admin | Create and suspend stores, manage their domains |

## MVP requirements

### Tenancy
- **TEN-1** A platform admin creates a store and invites its owner by email. There is no self sign-up for stores.
- **TEN-2** Each store is reached on a subdomain and, optionally, on its own domain with HTTPS.
- **TEN-3** No store can read or change another store's data.
- **TEN-4** The same email address can have separate accounts in several stores.
- **TEN-5** Nothing a customer sees (pages, errors, emails, SMS, cookies) names the platform or another store.
- **TEN-6** Every store has one branch in the MVP. Prices, availability, delivery areas, carts and orders belong to a branch, so that more branches can be added later.
- **TEN-7** A suspended store shows a neutral "closed" page. Its data is kept.

### Branding
- **BRA-1** An owner sets the store name, tagline, logo, favicon, brand colour and accent colour.
- **BRA-2** The shop has one template in the MVP. The code allows more templates to be added.
- **BRA-3** Colours that make text unreadable (contrast below WCAG AA) are refused.

### Catalogue
- **CAT-1** Browse by category, and by the collections "Organic" and "Weekly deals".
- **CAT-2** Filter by type, organic, Swedish origin, offer and highest price. Sort by popularity, price and name.
- **CAT-3** Search with suggestions.
- **CAT-4** A product shows price, comparison price, size, origin, description, storage, **ingredients and allergens**.
- **CAT-5** An offer shows the lowest price of the 30 days before the reduction. The system works this out; staff cannot type it.
- **CAT-6** Unavailable products are shown as "Out of stock" and cannot be added. There are no stock counts.

### Accounts
- **ACC-1** Register with email and password, confirm the email address, sign in, sign out.
- **ACC-2** Reset a forgotten password with a link that works for 1 hour.
- **ACC-3** Edit profile, change password, manage addresses and a default address.
- **ACC-4** Delete the account. Orders are kept without a link to it, for bookkeeping.

### Cart and promo codes
- **CRT-1** The cart is kept between visits, for guests too. Signing in merges the guest cart into the account's cart.
- **CRT-2** Delivery is free from a limit the store sets, compared with the subtotal before discount. Otherwise a fixed fee applies.
- **CRT-3** Promo codes give a percentage off products, with optional dates and "first order only". First-order codes need a signed-in customer with a confirmed email.

### Checkout and orders
- **ORD-1** Guests and customers can order. Name, email, phone and address are required.
- **ORD-2** The postcode must be in the store's delivery area. The customer is told before filling in the rest.
- **ORD-3** Prices, offers and availability are checked again on the server when the order is placed. If something changed, the customer sees the change and confirms again.
- **ORD-4** Pressing "Place order" twice creates one order.
- **ORD-5** An order keeps its own copy of names, prices, VAT, address and delivery text. The VAT is final when the order is delivered.
- **ORD-6** The order is confirmed by email and by SMS, both with a private link to the order. SMS can be turned off for the whole platform (open question 5).
- **ORD-7** Status: placed, packed, out for delivery, delivered, or cancelled.
- **ORD-8** The customer can cancel until the order is packed.
- **ORD-9** Customers see, search and filter their orders and can order again.

### Payment on delivery
- **PAY-1** The customer pays with cash or card at the door. Checkout shows only "Pay on delivery".
- **PAY-2** Staff record the method when they hand over the order. Delivered and paid are saved in one step.
- **PAY-3** Cash is rounded to whole kronor. Card is exact. Both amounts are shown to the staff.
- **PAY-4** If nobody is home or the customer refuses, staff cancel with a reason.
- **PAY-5** An owner can correct a wrong payment record. The correction is logged.
- **PAY-6** The customer gets a receipt when the order is delivered: by email, and printable from the order page. It shows the store's legal name and organisation number, order number, date of delivery, products, VAT per rate, the total and how it was paid.

### Store admin
- **ADM-1** Order queue by status, with search and order details.
- **ADM-2** While packing, staff can lower a quantity or remove a missing product. The total is worked out again and never goes up. The customer is emailed.
- **ADM-3** A delivery page for phones: address, map link, call button, note, amount to collect.
- **ADM-4** Manage products, categories, images, prices, offers and availability. Import products from CSV.
- **ADM-5** Manage promo codes, delivery fee, free-delivery limit, postcodes, delivery text, opening hours and contact details.
- **ADM-6** Invite and remove staff. Removing someone ends their admin access and keeps the history of what they did. They can still shop as a customer.
- **ADM-7** Edit the texts of the terms, privacy, delivery, returns and contact pages.

### Shopping lists
- **LST-1** Create and delete lists, add and remove products, save the cart as a list, add a whole list to the cart.
- **LST-2** Save products with the heart button.

### Quality
- **QUA-1** WCAG 2.2 AA. The designs already have labels, focus styles and keyboard support; keep them.
- **QUA-2** Works on phones from 360 px wide. Browsing works without JavaScript.
- **QUA-3** Product and category pages load their main content within 2.5 s on 4G (LCP, 75th percentile).
- **QUA-4** Daily backups, with a restore that has been tested.
- **QUA-5** Interface texts are in message files, in Swedish and English. Products and categories have one language, the store's own.
- **QUA-6** Personal data is deleted automatically when it is no longer needed.

## After the MVP

Online payment (card, Swish), reviews and ratings, recommendations, Google sign-in, delivery slots, marketing emails, more templates, several branches per store, substitutions, stock counts, sale by weight, SMS on delivery status, store self sign-up, a sending domain per store.

## Rules to follow in Sweden

This is a summary for building, not legal advice. Confirm the points marked † with an accountant or lawyer before launch.

- **Food information in Swedish.** Contents, weight and allergens must be shown before purchase, clearly and in Swedish. [Konsumentverket](https://web-prod.konsumentverket.se/en/articles/purchasing-food-online/)
- **Prices.** Show the total price with VAT, the comparison price, and the lowest 30-day price for reductions. [Konsumentverket](https://konsumentverket.se/en/articles/the-price-information-act)
- **VAT.** Food has 6% from 1 April 2026 to 31 December 2027, and 12% otherwise. [Riksdagen](https://www.riksdagen.se/en/news/articles/2026/feb/25/temporarily-reduced-vat-on-food_cmsd274f5ec-c794-4c1f-8eaf-7811a27dfcb5en/) The rate follows [the day of delivery, not the day of payment](https://data.riksdagen.se/dokument/sfs-2023-200.text) (VAT Act, chapter 7, section 4), so an order placed in December 2027 and delivered in January 2028 gets the new rate. † That this is right for our orders, which products count as food, and the VAT on the delivery fee.
- **Cash register.** Distance and home sales are listed as exempt. [Skatteverket](https://skatteverket.se/foretag/drivaforetag/kassaregister/undantagfrankravpakassaregister.4.6efe6285127ab4f1d2580005105.html) † That this covers payment at the door.
- **Receipt.** † What it must contain, how it shows a corrected payment, and what a business customer needs, below and above 4,000 kr.
- **Withdrawal.** Perishable food cannot be returned, but other goods usually have a 14-day right. The returns page must say so. Since 19 June 2026 a web shop must offer a withdrawal function on the site for goods that have a right of withdrawal ([Act 2005:59](https://lagen.nu/2005:59), chapter 2, section 10 a). † Check with a lawyer if and how it applies to our stores.
- **Draft pages.** † The texts a new owner starts from (terms, privacy, delivery, returns, contact) are our proposals, not legal advice. A lawyer should check them before launch.
- **GDPR.** † Each store is expected to be the controller and the platform its processor, which needs an agreement with every store.
- **Keeping data.** Bookkeeping records are kept for seven years; other personal data only as long as it is needed. The periods are in the [data model](data-model.md#keeping-and-deleting-data). † The periods, and which order details count as bookkeeping records.

## Open questions

| # | Question | Assumed until decided |
| --- | --- | --- |
| 1 | What does the customer see instead of a delivery time? | A text the store writes, such as "Delivered the next day, 16:00–20:00" |
| 2 | Is Swedish needed at launch? | Yes, because food information must be in Swedish. Build in English, translate before launch |
| 3 | Own server or managed hosting? | One EU server, see [ADR 7](adr/0007-hosting.md) |
| 4 | What is the platform's own domain? | `PLATFORM_DOMAIN` setting; must be neutral, because store subdomains use it |
| 5 | Paid SMS or email only at launch? | Open. Testing shows texts on a page, or sends them through the owner's Mac and iPhone; the sender can be swapped, see [ADR 6](adr/0006-notifications.md) |
