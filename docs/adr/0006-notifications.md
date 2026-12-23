# 6. Email and SMS through an outbox table

Status: accepted, 2026-12-23

## Context
Orders are confirmed by email and SMS. An order must not fail because a provider is down, and a confirmation must not be sent for an order that was not saved.

## Decision
- The order's transaction also inserts rows in `notifications`. A worker sends them and retries with growing pauses, at most 5 times.
- The worker runs in the app process and claims rows with `for update skip locked`.
- **SMS:** one SMS per order, for the confirmation only, within 160 characters. The sender is a small interface, chosen with `SMS_PROVIDER`:

  | Value | Use |
  | --- | --- |
  | `log` | Default. Writes to the log. Automated tests always use it |
  | `android` | Manual testing. An Android phone with [SMS Gateway for Android](https://github.com/capcom6/android-sms-gateway) in local mode, on the same network, sends from the owner's own SIM |
  | `none` | No SMS. The order is confirmed by email only |
  | `46elks` | Suggested for launch, **not decided**. Swedish, processes data in the EU, [0.52 SEK per part](https://46elks.com/static/pricing.json) |

- With `android`, only numbers in `SMS_TEST_RECIPIENTS` get a message, and the app refuses to start with it in production.
- **Email:** any EU provider, over SMTP. Choose it in the launch milestone.
- The sender name is the store's. Replies go to the store's address. The sending domain is neutral.

## Why not
- **The owner's phone at launch:** the text comes from a private number instead of the store, stops when the phone is off, and "free SMS" plans often do not allow automated sending.
- **A queue such as Redis:** one more service to run, for few messages.

## Consequences
- A message can be sent twice if the app stops at the wrong moment. That is accepted.
- With a paid provider, an SMS sender name can have 11 characters and may need registration for each store. Check this before launch.
