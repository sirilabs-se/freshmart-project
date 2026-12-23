# 1. One shared database with row-level security

Status: accepted, 2026-12-23

## Context
Each grocer gets its own store. Later, one company should be able to run several branches. The platform starts small and one person runs it.

## Decision
- All stores share one database and one set of tables. Each row carries a `tenant_id`.
- PostgreSQL row-level security enforces the split, in addition to the code.
- Each store has `branches`, with exactly one in the MVP. Prices, availability, delivery areas, carts and orders belong to a branch from the start.

## Why not
- **A database or schema per store:** safer apart, but every migration and backup is multiplied by the number of stores.
- **Checks in code only:** one forgotten `where` would leak another store's customers.
- **Adding branches later:** would mean moving prices and orders in live data.

## Consequences
- Store data is only reachable inside a transaction that sets the store.
- Going to several branches needs a branch picker and admin pages, not a new data model.
- A store with special demands can be moved to its own database later, because all its rows are marked.
