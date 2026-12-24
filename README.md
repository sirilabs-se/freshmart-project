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
npm run dev        # the components are at http://localhost:5173/dev/components
```

The hostname decides the store: a store is at `http://<slug>.localhost:5173`, platform admin at `http://admin.localhost:5173`, and `localhost` itself shows only "page not found". Browsers send every `*.localhost` address to your own machine. The local database has no stores until the sample stores come (task 1.3).

`npm run db:reset` deletes the local database and sets it up again.

To run the built app:

```sh
npm run build
PROTOCOL_HEADER=x-forwarded-proto node --env-file=.env build
```

The built app needs a proxy in front of it that sends `X-Forwarded-Proto` (in production, Caddy). Without the header it assumes `https`, so every form posted over plain `http` is refused as coming from another site. `ORIGIN` must not be set: it would give every request the same hostname. The browser tests send the header themselves.

To run every check, with the database running:

```sh
npx playwright install chromium   # once, for the browser tests
npm run verify
```

The other commands are listed in [CLAUDE.md](CLAUDE.md#commands).
