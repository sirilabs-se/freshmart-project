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
npm run dev        # http://localhost:5173; the components are at /dev/components
```

`npm run db:reset` deletes the local database and sets it up again.

To run the built app:

```sh
npm run build
ORIGIN=http://localhost:3000 node build   # see .env.example
```

To run every check, with the database running:

```sh
npx playwright install chromium   # once, for the browser tests
npm run verify
```

The other commands are listed in [CLAUDE.md](CLAUDE.md#commands).
