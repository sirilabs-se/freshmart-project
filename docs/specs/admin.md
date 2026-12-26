# Admin pages

Orders, Order, Deliveries and the packing slip are designed in [design/admin](../design/admin/); the other pages have no designs yet. Reuse the shop's tokens and components (`btn`, `field`, `card`, `choice`, `modal`), with a plain layout: menu on the left, content on the right. On phones the menu becomes a bar at the bottom.

The admin always uses the default green theme, not the store's colours. Interface language: Swedish or English, chosen per person.

## Store admin, `/admin`

Staff see Orders and Deliveries. Owners see everything.

### Orders, `/admin/orders`
- Tabs with counts: New, Packed, Out for delivery, Delivered, Cancelled. New is first, oldest on top.
- A row shows number, time, name, postcode, number of items, total and a note mark.
- Search by order number, name or phone.
- The list checks for new orders every 30 seconds and says "2 new orders" without moving the list.

### Order, `/admin/orders/[number]`
- Items as a packing list with a checkbox each. Ticks are only a help and are not saved.
- Each item has a stepper that can only go down. Zero means missing. Saving shows the old and new total and asks for confirmation.
- One main button, by status: "Mark as packed", "Send out", "Deliver and take payment".
- "Cancel order" asks for a reason: customer asked, not home, refused, out of stock, other.
- A history of who did what and when.
- "Print" gives a packing slip.
- If someone else changed the order meanwhile, nothing is overwritten: "This order was changed by Anna. Reload to continue."

**Differs from the designs:** the tabs, the search and the page are in the address, so that they work without JavaScript; the list has 50 orders a page. A change by the customer says "by the customer". An order the customer cancelled has no reason. The delivery fee stays when quantities are lowered. A customer may still cancel a new order whose quantities were lowered. The packing slip has no menu, and its store name and order number are repeated above the table's heading on every page.

### Deliveries, `/admin/deliveries`
Made for a phone in one hand.
- Orders that are out, grouped by postcode.
- Each card: name, address with door code, note, amount, and large "Map" and "Call" buttons.
- "Deliver" opens a sheet with two buttons:

  > **Order FM001236**
  > [ Card: 244.60 SEK ]
  > [ Cash: 245.00 SEK ]

- One tap picks the method, a second tap on "Confirm paid" saves. "Could not deliver" is below, and asks for a reason.
- Without a connection, show an error and keep the choice, so that staff can try again. There is no offline mode.
- "Could not deliver" cannot be pressed while a payment is being saved.
- "Map" sends Google only the street, postcode and city, in a new tab and without a referrer. "Call" is left out once the phone number is emptied.
- Without JavaScript, "Deliver" opens a page of its own, `/admin/orders/[number]/deliver`, with the same choices.

### Products, `/admin/products` (owner)
- Table with picture, name, category, price, offer, status and an "In stock" switch that saves at once. Cards on a phone. 50 a page.
- Staff see the same list with the switch, and have "Products" in their menu. They cannot open the form.
- The address (slug) is suggested from the name and can be changed until the product is first published, then never.
- Search, and filters for category and status.
- The form has four parts: basics; contents (quantity, unit, ingredients, allergens, origin, storage); price (price, offer price, offer dates); picture (shown before saving; replace, or remove unless the product is published).
- Next to the ingredients field, staff are told to write allergens in CAPITALS (`WHEAT flour`), so that they stand out in the shop.
- The comparison price and the "was" price are shown while typing and cannot be edited. If the offer is not below the lowest 30-day price, explain why it will not be shown as an offer.
- To publish, a product needs a price, a quantity, a category and a picture. Products published without a picture stay published, and the form says that it is missing. Food also needs ingredients and an allergen choice; fresh single-ingredient goods can tick "Single ingredient" instead of listing ingredients. Goods that are not food need no allergen choice.
- "Archive" replaces deletion.

### Import, `/admin/products/import` (owner)
- Upload a CSV made from the template that can be downloaded there. UTF-8, comma or semicolon, up to 5,000 rows and 5 MB. An empty cell changes nothing, `-` empties a field.
- First a preview: new, changed and faulty rows, each fault with its row number. Nothing is saved until the owner confirms. Faulty rows are skipped.
- Products are matched by `slug`, categories by their slug. New products become drafts. An import never publishes, archives or changes a picture. A product changed after the preview is left as it is and named.

### Categories, `/admin/categories` (owner)
Name, address, intro, picture and order ("Move up", "Move down"). The address is suggested from the name and fixed once saved; `organic` and `deals` are refused. A category with products of any status cannot be deleted.

### Promo codes, `/admin/promo-codes` (owner)
Code, percentage, first and last day (both included, Swedish time), first order only, active. The list shows the status and how many orders used each code, cancelled ones counted and shown apart. A used code can only be turned off and on. An unused one can be changed and deleted, and carts that hold it lose it. 100 % asks first.

### Settings, `/admin/settings` (owner)
- **Brand** (`/brand`): name, tagline, logo, favicon, two colours or the standard ones, live preview, contrast warning that blocks saving. Logo and favicon: JPEG, PNG or WebP, at most 5 MB.
- **Delivery** (`/delivery`): fee, free-delivery limit, delivery text, postcodes (one per line, such as `111` for all that start with 111) with a "test a postcode" field. Saving without any postcode asks first.
- **Store** (`/store`): legal name, organisation number, contact details, opening hours, social links, language, order prefix (for new orders; the number goes on counting).
- Brand, Delivery and Store each have their own "Save". A form that is behind what another person saved changes nothing and says so.
- **Pages** (`/pages`): the five content pages, each in Swedish and English, as written, missing or showing the store's language instead. Markdown editor with a preview made like the shop's page, at most 50,000 characters. "Remove the text" asks first. A text changed by someone else since it was opened is not overwritten.
- **Staff** (`/staff`): everyone with a role (name, email, role, last active) and the open invites, with "Send again" and "Withdraw". Invite by email, change role, remove. An owner cannot change or remove themselves. The last owner cannot be removed. Removing someone signs them out at once and makes them an ordinary customer; their name stays in the order history. They can be invited again.

### Payment correction (owner)
On a delivered order, "Correct payment" changes the method and with it the amount, with a comment of at most 500 characters that is required. Who took the payment, when, and the VAT stay as they were. It is added to the history.

## Platform admin, `admin.PLATFORM_DOMAIN`

- **Sign-in** (`/platform/login`): email and password. There is no page for registering, for more admins or for changing the password.
- **Stores** (`/platform`): name, address (a link), status, and orders placed in the last 30 days, cancelled ones not counted. Sorted by name, with a search on name and address.
- **New store** (`/platform/stores/new`): name, address name (slug, suggested from the name, with the full address shown), language (Swedish chosen) and the owner's email. The slug follows the database's rule, cannot be changed later, and may not begin with `xn--` or be a name the platform may need (`mail`, `smtp`, `api`, `status` and the like, listed in `domain/store-form.ts`). Creates the store, its settings, one default branch and eight starting categories without pictures, then emails the owner an invite that works for 7 days. The shop is open but takes no orders until the owner adds delivery areas.
- **Store page** (`/platform/stores/[id]`): name, address, status and the owner: "No owner yet" with the invited email and how long the invite works, or "Has an owner" without a name or email. While there is no owner, "Send again" and a field for another address.
- **Draft pages:** nothing is stored for them, because every stored page is public. A page without a text opens in the owner's editor with a draft in its language † (not right after the owner removed its text). What the owner must fill in is marked like `[[return address]]`, and a text with a mark left is not saved.
- **Store:** suspend and reopen (type the store's name to confirm); domains.
- **Domains:** add a hostname, see the DNS record to create, press "Check", choose the main one. A hostname gets a certificate only after the check succeeds.
- The platform admin cannot open a store's customers or orders from here.
- Platform admins are made with `npm run platform:admin`, not through a page. Run again for the same email, it sets a new password and ends the sessions.

## States every page needs

Loading, empty, error, no permission, and saved. Actions that cannot be undone ask first.

- "Mark as packed" and "Send out" save without asking, because staff use them all the time and the order can still be cancelled.
- If every quantity is zero, nothing is saved and the page offers "Cancel order" instead.
- A dialog stays open while it saves, and keeps what was typed if saving fails.
