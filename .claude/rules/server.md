---
paths:
  - "src/lib/server/**"
  - "src/hooks.server.ts"
  - "src/routes/**/*.server.ts"
---

# Server code

The hard rules are in `docs/agents/RULES.md`, and the reasons in `docs/architecture.md`.

- Load functions and form actions stay thin: check the input, call one module function, return plain data.
- Module functions take a `TenantTx`, the transaction that `withTenant()` hands out. It is its own type, so the type checker catches a call without a store.
- When one action changes data in two modules, the caller opens the transaction and passes it to both.
- `index.ts` exports only what other code needs.
- Expected problems, such as "outside the delivery area", are returned as typed error codes. The page turns them into text.
