# 3. Our own sign-in, with accounts per store

Status: accepted, 2026-12-23

## Context
Customers must not notice that stores share a platform. The same email must be able to register in two stores, with different passwords.

## Decision
- `accounts` is unique on `(tenant_id, email)`. Staff and owners are accounts with another role.
- We build email and password sign-in ourselves: Argon2id, random session tokens, hashed in the database.
- Platform admins are in a separate table with separate sessions.

## Why not
- **Better Auth:** the library that Svelte's own tool sets up, but it looks users up [by email alone](https://www.answeroverflow.com/m/1395724843693113374). Separate accounts per store would mean working around it.
- **A hosted service:** adds cost per user, and most assume one shared account.

## Consequences
- We are responsible for security-critical code, so it is small, fully tested and reviewed with extra care. Follow the session approach in [Svelte's auth guide](https://svelte.dev/docs/kit/auth).
- Google sign-in after the MVP needs an `account_identities` table. Nothing else changes.
