# Storefront: changes from the designs

Build the pages in [`design/`](../design/) as they are, except for what is listed here. The designs keep their data in the browser; the real shop keeps it on the server.

## Addresses

| Design | Route |
| --- | --- |
| `index.html`, `home.html` | `/` (guest or signed in) |
| `products.html?category=` | `/c/[category]`, also `organic` and `deals` |
| `products.html?q=` | `/search?q=` |
| `product.html` | `/p/[slug]` |
| `cart.html`, `checkout.html` | `/cart`, `/checkout` |
| `confirmation.html` | `/o/[token]?placed=1` |
| `order.html` | `/account/orders/[number]`, and `/o/[token]` for the private link |
| `orders.html`, `lists.html`, `addresses.html`, `profile.html` | `/account/orders`, `/account/lists`, `/account/addresses`, `/account/profile` |
| `login.html`, `register.html`, `verify-email.html` | `/login`, `/register`, `/verify-email` |
| `forgot-password.html`, `reset-password.html` | `/forgot-password`, `/reset-password` |
| Not designed | `/terms`, `/privacy`, `/delivery`, `/returns`, `/contact` |

Filters and sorting are kept in the address, so a filtered page can be shared.

## Everywhere

- Store name, tagline, logo, colours, opening hours, free-delivery limit, contact details and social links come from the store's settings. "FreshMart", "Stockholm" and "Fresh • Organic • Local" are only sample data.
- Hide a social link the store has not filled in, and any other part it has left empty.
- The footer also shows the legal name and organisation number, and a choice between "Svenska" and "English" (not in the design). Without a choice, the store's default language applies.
- A content page without a text is a 404 and has no footer link. `/contact` also shows the contact details, and works from them alone.
- Amounts are written `39,90 kr` in Swedish and `39.90 SEK` in English.
- Remove the footer links to FAQ, help centre and cookie policy, and "Need help?" on the sign-in pages. Link to `/contact` instead. The shop uses only necessary cookies; say so on the privacy page.
- On the sign-in pages the contact link is in the header from `sm` up, and centred under the card on phones.
- Remove "Premium member".

## Left out of the MVP

| Remove | Where |
| --- | --- |
| Stars, ratings and reviews | Product cards, product page |
| "Recommended for you" and "Often bought together" | Home, cart |
| Personal notes such as "In your last order" | Category tiles, product cards |
| "Continue with Google" | Sign in, register |
| Delivery day and time | Checkout, orders, and texts such as "You choose the time" |
| Disabled "Card" and "Swish" choices | Checkout |
| "Messages from us" | Profile |

## Page by page

**Home, guest.** The three facts are the delivery fee and free-delivery limit, the store's delivery text and "Pay on delivery". A section with nothing in it is left out. "Fresh picks" shows products marked as featured. The "20% off" block shows only to visitors who are not signed in, when the store has a first-order code that works now, and uses its real code and percentage: with several, the highest percentage, then the first code in the alphabet. The text beside "Create account" mentions the code under the same condition.

**Home, signed in.** Keep the account links, categories, "Order again" (last delivered order) and deals. "Deals for you" becomes "Weekly deals". "Order again" shows the date of the order, up to 6 of its products that can be bought now, "Add all … to cart", which adds exactly those in the quantities first ordered, and "All previous orders". Hide it when there is no delivered order, or nothing from it can be bought.

**Product list.** Sorting is by "Most popular" (the most ordered in the last 30 days, then by name), which is the first choice, name, lowest price or highest price. Filters are in the address: `type`, `organic`, `swedish`, `offer`, `max` (kronor), `sort` and `show`. An offer shows the earlier price struck through, with a note that it is the lowest price of the 30 days before the offer, and the saving in percent, never rounded up.

**Search.** `/search?q=` shows the same list, sorted by "Best match" unless another sorting is chosen: names with a word that starts with the text first, then the rest, each by name. Every word must be in the product's name, type or category; upper and lower case are the same, but `a` does not find `å`. Without a text it shows all products. The page is `noindex`. Suggestions start at the second character.

**Product.** Add "Ingredients" and "Allergens" to the facts. Show "Contains no listed allergens" only if staff chose that; otherwise a product without allergen data cannot be published. "You may also like" shows up to 4 other products from the same category, available ones first, then by name. Allergens are named in the page's language, in the order of the regulation; in the ingredients they are written in CAPITALS by staff. When nothing is stated, the row is left out. A sharing picture is left out while the picture is an SVG drawing.

**Out of stock.** The Add button is replaced by a grey "Out of stock" label. In the cart, such a line is marked and must be removed before checkout.

**Cart.** A visitor gets a cart with the first product added. "Add" becomes one less and one more; one less at 1 removes the product. At 99 of a product, or 100 products, it says so. A product that has become unavailable or archived stays as a marked line, is not counted, can only be removed, and blocks the checkout. The header's button shows the number of items and, on wider screens, the subtotal; it opens the drawer, or without JavaScript the cart page. "Clear cart" asks first. The button to the checkout comes with the checkout.

Promo errors: nothing typed, unknown code, expired, sign in to use it (with a link to sign in that comes back to the cart), only for a first order, too many refused codes. The error is at the field and what was typed stays. An applied code shows as "CODE: 20% off your first order" with "Remove", and the field is hidden. A code that has stopped working stays, says why and that there is no discount, and another can be typed. The sums, also in the drawer, have a "Discount" row when there is a discount. Free delivery is judged on the amount before it.

**Checkout.** A button "Go to checkout" is on the cart page and in the drawer; a product that is not available turns it off.
1. Address first, because the postcode decides whether delivery is possible. It is checked as it is typed; without JavaScript a button "Check" does it and keeps what was typed. Outside the area: "We do not deliver to 123 45 yet", and the order button is off.
2. Then contact details, then "Note to the driver (optional)".
3. "Delivery" shows the store's delivery text in place of day and time.
4. "Payment" shows one line: pay by cash or card when the order arrives.
5. If prices, products, quantities, the discount or the delivery fee changed, stay on the page, list each change with the old and new value and ask the customer to press the order button again. The page never shows a new cart without listing what differs, also after another refusal or a change in the drawer.
6. The email and phone fields say what they are used for: the confirmation, and calls about the delivery. Mention SMS only when it is on.
7. The form asks for one "Full name". Pressing the button twice places one order. A product that ran out is named, and is removed on the page itself, so that nothing typed is lost; a promo code that stopped working shows as a changed discount, with the reason under the sums.
8. The order button says "Order and pay on delivery", because by EU law the button itself must say that ordering means paying. "You pay … when the order arrives" and the links to the terms and the privacy policy are below it, each only if the store has that text.
9. A signed-in customer gets their details and default address filled in and can choose another saved address. Under the address fields they can tick "Save this address to my account", unticked from the start, and then give the address a name, which is required. It is offered with fewer than 20 saved addresses and when the typed address (street, details, postcode and city) is not saved already; without JavaScript it is offered also for a saved one. The address is saved only if the order is placed. The first one becomes the default, and a later one does not change the default. A guest sees "Already have an account? Sign in" and comes back to the checkout.
10. If the order or a removal gets no answer, or the server fails, the page keeps what was typed and the same key and says to press again, which cannot order twice. Without JavaScript the browser shows its own error.

**Confirmation and order.** The thanks of the confirmation show only while the order is `placed`; after that the same address shows the order. Show the delivery text instead of a date and time. Show the VAT per rate below the total. After delivery, show "Paid by card" or "Paid by cash" with the amount, also after a correction. If staff removed products, show the old quantity struck through and "Some products were out of stock". The pages show the order's own copies, without pictures; times are Stockholm time.

**Order status shown to customers**

| Status | Label | Finished steps |
| --- | --- | --- |
| `placed` | Processing | 1 |
| `packed` | Processing | 2 |
| `out_for_delivery` | Out for delivery | 3 |
| `delivered` | Delivered | 4 |
| `cancelled` | Cancelled | none |

The design marks an order that is out as two finished steps; use the table above, and mark the last finished step as the current one.

**Guest order link.** Shows the order and the cancel button while it is allowed (the button comes with cancelling). It works for 90 days from when the order was placed. It never shows other orders. A wrong, old or other store's link gives the same 404 page.

**Register.** If the email already has an account, show the normal "check your email" page and send an email that says so. The side of the card shows the store's delivery terms. The 20% offer and its code come with task 4.2.

**Confirm.** The link opens a page that asks for the password; with it the address is confirmed and the customer is signed in. This replaces "Your email is confirmed". A wrong, used or old link says so and offers a new one, without telling whether an account exists. The page sends `noindex` and `Referrer-Policy: strict-origin`.

**Forgotten password.** "Check your email" says that the link works for 1 hour, instead of the design's countdown. A new password confirms an address that was not confirmed, ends all sessions, and does not sign the customer in. A wrong, used or old link offers a new one.

**Sign in.** One message for an unknown email and a wrong password. After signing in the customer is back where they were.

**Account menu.** The name, or the email until there is one; Profile, Orders, Addresses and "Sign out". Other links are added as their pages are built. The account navigation shows the same pages.

**Choosing a password** (register, reset password and profile). Below the field are four strength bars and a word: Weak (0 or 1 rules met), Fair, Good or Strong, in red, yellow, yellow and green; an empty field shows only "Password strength". The rules are below the bars, hidden until the field gets the focus. They stay open when the focus leaves, close when all four are met and open again when one is not. This differs from the design's pop-up, which closes on blur: here the page would move under a tap on the checkbox below. Without JavaScript the rules are written out below the field.

**Profile.** First name, last name and a Swedish phone number, stored as `+46…`. In these and in the address fields, control characters (line breaks included) and the characters that force the direction of text (U+202A to U+202E, U+2066 to U+2069) are refused, and a text with nothing visible in it counts as empty. The email is shown but cannot be changed in the MVP, because a new address would have to be confirmed. "Forgot password?" is next to the current password, and `/forgot-password` works for someone who is signed in. Add "Delete account", confirmed with the password; staff and owners do not see it.

**Addresses.** At most 20.

**Deliver to.** Only for signed-in customers: guests type their address at the checkout. It shows "Deliver to" with the street of the default address, or "Add an address", in the header on wide screens and in the menu on small ones; a long street is cut off on screen. It opens "Where should we deliver?" with the saved addresses, the default chosen, "Deliver here", "Add a new address" and "Edit saved addresses"; without any address it opens on the form. The choice becomes the default, also a new address, unlike one added on `/account/addresses`; a new one with exactly the fields of a saved one chooses that one instead of adding it again. The dialog says before saving when the store does not deliver to an address, which can still be saved. Afterwards: "Delivering to …", and an open checkout takes over the address, keeping the rest. Without JavaScript it is a link to `/account/addresses`.

**Orders.** `/account/orders` lists the account's own orders, newest first, 20 per page, with up to 5 product pictures (of the products as they are now) and "+3". The search looks for the text in the order number and the product names; with the filter (All, Processing, Out for delivery, Delivered, Cancelled) it is in the address. Orders placed as a guest are not listed, even with the same email. An unknown number and another customer's order give the same 404.

**Cancel.** On the list, the order page and the private link, only while the order is `placed`, and only after a question (a dialog, or on the page without JavaScript): "Order … will not be delivered. This cannot be undone." If the store has packed it meanwhile, the page says so with the store's phone and email. Orders that are `packed` or out for delivery show how to contact the store instead. A cancelled order says "Nothing to pay". The email "Cancelled" has the number and total and no link; there is no text message.

**Receipt.** A delivered order has "Show receipt", on the order page and behind the private link: `/account/orders/[number]/receipt` and `/o/[token]/receipt`, with the access rules and headers of the order page. It is black and white, without the shop's header and footer, with "Print", and holds the same values as the email, in the language of the page. The store's details are those of the day of delivery; an order delivered before receipts shows today's. After a corrected payment it shows the new method and amount and the day of the correction; no new email is sent. An order that is not delivered gives 404.

**Order again.** On delivered and cancelled orders in the list, and on every order page of the account. It adds to what is in the cart, at today's prices, without the old promo code. It says how many items were added, names the products that are gone, hidden or out of stock, and says when a limit of the cart stopped some.

## Messages

| When | Email | SMS |
| --- | --- | --- |
| Registered | Confirm your address | |
| Forgot password | Reset link | |
| Invited as staff | Link to choose a password and accept | |
| Account not used for 23 months | Will be deleted in 30 days; sign in to keep it | |
| Order placed | Full order with VAT and link | Store, order number, total, link |
| Products removed while packing | New total | |
| Cancelled | Yes, with the reason if staff cancelled | |
| Delivered | The receipt: the store's details, products, sums, VAT per rate and how it was paid; no link | |

The email of a placed order does not include the customer's note to the driver: anyone can order with someone else's address, and the note would carry their text and links from the store. The order page shows it.

Messages use the language the customer ordered in.

**The order's text.** One SMS: the store's name, the order number, the total and the private link, and nothing the customer typed. At most 160 characters of the GSM 03.38 alphabet: other letters in the store's name are replaced, and a long name is cut, never the number, the total or the link. When even those do not fit, because of a very long hostname, no text is sent. Only to a Swedish mobile number (070, 072, 073, 076, 079), at most 5 to one number and 200 from one store in 24 hours; otherwise the order is placed with its email only.
