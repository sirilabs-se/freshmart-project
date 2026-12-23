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
| `npm run dev` | Starts the app on http://localhost:5173 |
| `npm run build` | Builds the app into `build/`; start it with `node build` |
| `npm run check` | Generates the message code, then type-checks |
| `npm run lint` | Prettier check and ESLint |
| `npm run format` | Formats the code |
| `npm run verify` | Runs every check: `check`, then `lint` |

Node 26 is required (`.nvmrc`).
