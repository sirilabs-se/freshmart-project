# FreshMart Project

A platform where grocers each run their own branded online store. Customers order online and pay on delivery.

- [Status](STATUS.md): where the project is now
- [Documents](docs/README.md): requirements, architecture, specs and plan
- [Designs](docs/design/): open `index.html` in a browser to see the customer pages

## How to run

You need Node 26 (see `.nvmrc`; with nvm, run `nvm use`) and Docker with Compose, for the local database.

```sh
npm install        # also turns on the commit hook
cp .env.example .env
npm run db:setup   # starts PostgreSQL, creates the roles and the database, runs the migrations
npm run db:sample  # adds the two sample stores with their products
npm run dev
```

`./run.sh` does all of this in one step and keeps your data; `./run.sh --reset` deletes the local database first. Stop it with Ctrl+C. **On a network it starts the app for a phone**: the stores are then at the `nip.io` addresses it prints, not at `*.localhost`, and anyone on the network can reach it, as under [Open the app on a phone](#open-the-app-on-a-phone). So run it only on a network you trust.

Then open the sample stores at http://freshmart.localhost:5173 and http://akes-livs.localhost:5173. The hostname decides the store: a store is at `http://<slug>.localhost:5173`, platform admin at `http://admin.localhost:5173`, and `localhost` itself shows only "page not found". Browsers send every `*.localhost` address to your own machine. The components are at `/dev/components` on any of these.

Each sample store has a customer, an owner and a staff member who can sign in at `/login`. The emails are the same and the passwords differ, because accounts belong to one store:

| Store | Email | Password |
| --- | --- | --- |
| FreshMart | `customer@example.com` | `FreshMart-1!` |
| FreshMart | `owner@example.com` | `FreshOwner-1!` |
| FreshMart | `staff@example.com` | `FreshStaff-1!` |
| Åkes Livs | `customer@example.com` | `AkesLivs-2?` |
| Åkes Livs | `owner@example.com` | `AkesOwner-2?` |
| Åkes Livs | `staff@example.com` | `AkesStaff-2?` |

The owner and staff member use the store admin at `/admin`.

### The store admin

Sign in as the owner or the staff member on the store's own address. The pages so far:

| Address | What it does |
| --- | --- |
| `/admin` | Goes to the order list |
| `/admin/orders` | The store's orders |
| `/admin/orders/<number>` | One order: move its status, cancel it, lower quantities, correct a payment (owner) |
| `/admin/orders/<number>/slip` | The packing slip, for printing |
| `/admin/deliveries` | Orders that are out: map, call, deliver and take payment |

### Platform admin

`http://admin.localhost:5173` lists every store, with its status and the orders of the last 30 days, makes new stores and invites their owners. Make the first admin with:

```
npm run platform:admin -- you@example.com
```

It asks for the password twice and says which database it changes (the one in `DATABASE_PLATFORM_URL`, also in production). Run it again for the same email to set a new password, which ends that admin's sessions; that is also the way back in after a forgotten password. On a database from before this task, run `npm run db:migrate` first.

"New store" makes a store and emails its owner an invite, which `/dev/messages` shows. The owner accepts it, signs in at `http://<slug>.localhost:5173/login` and, under "Settings", adds delivery areas, the store's details and the pages; a page without a text opens with a draft. Until there is a delivery area, the shop takes no orders.

To check it by hand:

- Keep `/admin/orders` open and order as the customer in a private window. The list notices the new order within about 30 seconds.
- After changing an order, see at `/dev/messages` what the customer would get.
- Sign in as the customer and open `/admin`: it says "No access".
- An order of one store does not show in the other store's admin.
- Signed out, you are sent to sign in. `curl -sI http://freshmart.localhost:5173/admin/orders` answers `303` with the sign-in page in `location`.

### Try it as a customer

To try registration:

1. Register at `/register` with any made-up address.
2. Open `/dev/messages` (the message can take about 5 seconds) and follow the link.
3. Enter your password. You are now signed in.

The sample customers have a name, a phone number, two addresses and one order in each status; see them under "Account" in the header.

Sample promo codes for the cart: `FIRSTTIME20` (first order: register a new account, because the sample customers have orders), `SAVE10` and the expired `SUMMER15` in FreshMart; `VÄLKOMMEN10` in Åkes Livs.

For a forgotten password, follow "Forgot password?" on `/login`; the link is at `/dev/messages` too.

After 3 emails to one address, or 10 from your machine, within an hour, nothing more is sent. That is the rate limit, not a fault.

The nightly clean-up job runs in the app, after 03:00 and shortly after a start if a night was missed. To run it once by hand on the local database:

```
npm run job:nightly
npm run job:nightly -- --now=2029-01-01
```

**A later date deletes local data for good**: carts, sessions, old accounts and order details, as they would be then. `npm run db:reset` starts over.

`npm run db:sample` can run again at any time: it puts the sample stores' values back and leaves everything else alone. `npm run db:setup` does not run it, so it never overwrites what you changed by hand.

No email is sent in development. The messages the app would send show at `/dev/messages`, where a test message can be added. To send them over SMTP, set `EMAIL_PROVIDER=smtp`, `SMTP_URL` and `EMAIL_FROM` in `.env` (see `.env.example`).

`npm run db:reset` deletes the local database and sets it up again, with the sample stores. `docker compose down` stops the database and keeps its data.

### Send real text messages from your Mac

Nothing is sent by default: texts show at `/dev/messages`. To try a few real ones, sent by Messages on your Mac through your iPhone:

1. On the iPhone, under Settings > Apps > Messages > Text Message Forwarding, turn on your Mac. Both use the same Apple Account.
2. In `.env`, set `SMS_PROVIDER=mac` and `SMS_TEST_RECIPIENTS` to your own mobile number, such as `070 123 45 67`. Several are separated by commas.
3. Start with `npm run dev` and place an order with that number.
4. The first time, macOS asks whether the terminal may control Messages: allow it. It is under System Settings > Privacy & Security > Automation afterwards.

Only the listed numbers get a text; others fail with `not_allowed` at `/dev/messages`. The text comes from your own number and costs what your plan charges. A local order's link works on your Mac only, unless you run the app as under [Open the app on a phone](#open-the-app-on-a-phone).

To turn it off, set `SMS_PROVIDER=preview`, or `none` for no texts at all, and restart. The built app refuses to start with `mac`.

### Open the app on a phone

The phone and your machine must be on the same network. The dev server listens only on your own machine, so stop it and start it like this, with your machine's address in place of `192.168.1.6` (on a Mac: `ipconfig getifaddr en0`):

```sh
PLATFORM_DOMAIN=192.168.1.6.nip.io __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.nip.io npm run dev -- --host
```

The output should show a `Network:` address. Then open http://freshmart.192.168.1.6.nip.io:5173 or http://akes-livs.192.168.1.6.nip.io:5173 on the phone, typing `http://` yourself. The store comes from the hostname, so the bare IP address does not work, and a phone cannot resolve `*.localhost`. [nip.io](https://nip.io) is a free public DNS service that points these names to the address in them.

While it runs this way, use the same addresses on your machine too; plain `npm run dev` switches back. Anyone on the network can reach the app, including the test emails and their sign-in links at `/dev/messages`, so do this only on a network you trust.

If the phone cannot open the page:

- The name is not found: the router or the phone's private DNS may block names that point to a local address. Turn off VPN, iCloud Private Relay and mobile data.
- It loads until it times out: check that the phone is not on a guest network, and that the machine's firewall lets Node accept connections.

### The built app

To run the built app:

```sh
npm run build
PROTOCOL_HEADER=x-forwarded-proto node --env-file=.env build
```

The built app needs a proxy in front of it that sends `X-Forwarded-Proto` (in production, Caddy). Without the header it assumes `https`, so every form posted over plain `http` is refused as coming from another site. `ORIGIN` must not be set: it would give every request the same hostname. Behind a proxy also set `ADDRESS_HEADER=x-forwarded-for` and `XFF_DEPTH=1`, or all visitors share one sign-in limit. The browser tests send the header themselves.

Product pictures are uploaded to the folder in `STORAGE_DIR` (`storage` by default). Back it up with the database. The built app needs `BODY_SIZE_LIMIT=11M`, or a picture over 512 KB is refused; a `.env` made before this setting does not have it. A proxy in front must allow 11 MB too.

### Test online

To try the app from any device: it runs on your Mac, the database is on [Neon](https://neon.com), and a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) gives it a public address that only the email addresses you list get through. For testing only. The local setup does not change.

Once:

1. Create a free account at neon.com and a project: Postgres 18, region AWS Europe (Frankfurt). The region cannot be changed later.
2. `brew install cloudflared` (2026.9.3 or later).
3. Copy `.env.online.example` to `.env.online`. Paste Neon's **direct** address (connection pooling off) and the email addresses that may get in. Never share this file or paste it into a chat.
4. `npm run online:setup`

Then, each time:

```sh
npm run online                          # the freshmart store
npm run online -- --store=akes-livs     # the other store
```

It prints the public address. Visitors give their email address and the code sent to it. Emails and texts are not sent: they show on http://localhost:3000/dev/messages on the Mac. Stop with Ctrl+C.

- The Mac must stay on and awake. The address changes at every start, and links in old messages stop working.
- The app looks in the database every 5 seconds, so Neon never sleeps while it runs. The free plan gives about 400 hours a month: stop the app after testing.
- Use made-up customer details only.

### Checks

To run every check, with the database running:

```sh
npx playwright install chromium   # once, for the browser tests
npm run verify
```

Or one part at a time:

```sh
npm run messages             # first, if you have run dev or build since the last check
npm run test:unit            # no database needed
npm run test:db
npm run test:browser         # builds the app itself; ports 4173 to 4175 must be free
npx playwright test sign-in  # one file of browser tests
npx playwright test admin    # only the store admin's browser tests
npm run check                # types
npm run lint
npm run lint:architecture
```

The other commands are listed in [CLAUDE.md](CLAUDE.md#commands).
