# FreshMart

A platform where grocers each run their own branded online store. Customers pay on delivery.

@docs/agents/RULES.md
@docs/agents/WORKFLOW.md

## Read before changing code

| Document | Read when |
| --- | --- |
| The GitHub issue | Always |
| `docs/architecture.md` | Always |
| `docs/requirements.md` | The issue names a requirement id |
| `docs/data-model.md` | Changing the database, prices or totals |
| `docs/adr/README.md` | Before changing anything a decision covers |
| `docs/specs/storefront.md`, `docs/design/` | Building shop pages |
| `docs/specs/admin.md` | Building admin pages |
| `STATUS.md` | To see where the project is |

## Commands

| Command | Does |
| --- | --- |
| `npm install` | Installs packages and turns on the commit hook |
| `npm run dev` | Starts the app on http://localhost:5173. A store is at `<slug>.localhost:5173`, platform admin at `admin.localhost:5173`. With `DEV_PAGES=true` (as in `.env.example`), `/dev/components` shows the shared components on `localhost` and every `*.localhost` name |
| `npm run build` | Builds the app into `build/`; start it with `node build` |
| `npm run check` | Generates the message code, then type-checks |
| `npm run lint` | Prettier check and ESLint |
| `npm run format` | Formats the code |
| `npm run lint:architecture` | Module, import and colour rules (`dependency-cruiser`, `scripts/check-colours.ts`) |
| `npm run test:unit` | Unit tests (`*.test.ts`); no database |
| `npm run test:db` | Integration tests (`*.db.test.ts`) on a fresh `freshmart_test` database |
| `npm run test:browser` | Browser tests (`tests/browser/`) against the built app, on a fresh `freshmart_test` database |
| `npm run test` | All three kinds of test |
| `npm run verify` | Runs every check: `check`, `lint`, `lint:architecture`, then `test`. Needs the database running and Chromium installed (`npx playwright install chromium`) |
| `npm run db:setup` | Starts the local database, creates the roles and the database, runs the migrations. Safe to run again |
| `npm run online:setup` | Creates the roles, database and sample stores on Neon, from `.env.online`. Safe to run again. Refuses any host that does not end in `.neon.tech` |
| `npm run online` | Builds the app and serves one store on a public Cloudflare address, to listed email addresses only; `-- --store=akes-livs` for the other store. README, "Test online" |
| `npm run job:nightly` | Runs the nightly clean-up once on the local database; `-- --now=2029-01-01` as on that date, which deletes data. Refuses any host other than `localhost` or `127.0.0.1` |
| `npm run platform:admin -- name@example.com` | Makes a platform admin, or sets a new password and ends their sessions, on the database of `DATABASE_PLATFORM_URL`; also works in production |
| `npm run db:generate` | Generates a migration from the schema in `src/lib/server/db/` |
| `npm run db:migrate` | Runs the migrations as `fm_owner` |
| `npm run db:sample` | Adds the sample stores and their products, or puts their values back and moves the offers to today: http://freshmart.localhost:5173 and http://akes-livs.localhost:5173. Safe to run again. Refuses any host other than `localhost` or `127.0.0.1` |
| `npm run db:reset` | Deletes the local database, then runs `db:setup` and `db:sample`. Refuses any host other than `localhost` or `127.0.0.1` |

Node 26 is required (`.nvmrc`). The database commands need Docker with Compose and a `.env` copied from `.env.example`.
