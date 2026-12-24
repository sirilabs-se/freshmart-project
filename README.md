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

Then open the sample stores at http://freshmart.localhost:5173 and http://akes-livs.localhost:5173. The hostname decides the store: a store is at `http://<slug>.localhost:5173`, platform admin at `http://admin.localhost:5173`, and `localhost` itself shows only "page not found". Browsers send every `*.localhost` address to your own machine. The components are at `/dev/components` on any of these.

Each sample store has one customer who can sign in at `/login`. The email is the same and the password differs, because accounts belong to one store:

| Store | Email | Password |
| --- | --- | --- |
| FreshMart | `customer@example.com` | `FreshMart-1!` |
| Åkes Livs | `customer@example.com` | `AkesLivs-2?` |

To try registration:

1. Register at `/register` with any made-up address.
2. Open `/dev/messages` (the message can take about 5 seconds) and follow the link.
3. Enter your password. You are now signed in.

The sample customers have a name, a phone number and two addresses; see them under "Account" in the header.

Sample promo codes for the cart: `FIRSTTIME20` (first order, so sign in first), `SAVE10` and the expired `SUMMER15` in FreshMart; `VÄLKOMMEN10` in Åkes Livs.

For a forgotten password, follow "Forgot password?" on `/login`; the link is at `/dev/messages` too.

After 3 emails to one address, or 10 from your machine, within an hour, nothing more is sent. That is the rate limit, not a fault.

`npm run db:sample` can run again at any time: it puts the sample stores' values back and leaves everything else alone. `npm run db:setup` does not run it, so it never overwrites what you changed by hand.

No email is sent in development. The messages the app would send show at `/dev/messages`, where a test message can be added. To send them over SMTP, set `EMAIL_PROVIDER=smtp`, `SMTP_URL` and `EMAIL_FROM` in `.env` (see `.env.example`).

`npm run db:reset` deletes the local database and sets it up again, with the sample stores. `docker compose down` stops the database and keeps its data.

To run the built app:

```sh
npm run build
PROTOCOL_HEADER=x-forwarded-proto node --env-file=.env build
```

The built app needs a proxy in front of it that sends `X-Forwarded-Proto` (in production, Caddy). Without the header it assumes `https`, so every form posted over plain `http` is refused as coming from another site. `ORIGIN` must not be set: it would give every request the same hostname. Behind a proxy also set `ADDRESS_HEADER=x-forwarded-for` and `XFF_DEPTH=1`, or all visitors share one sign-in limit. The browser tests send the header themselves.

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
npm run check                # types
npm run lint
npm run lint:architecture
```

The other commands are listed in [CLAUDE.md](CLAUDE.md#commands).
