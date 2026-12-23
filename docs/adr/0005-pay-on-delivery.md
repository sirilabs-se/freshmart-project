# 5. Pay on delivery, and the life of an order

Status: accepted, 2026-12-23

## Context
The MVP has no online payment. Store staff deliver and take payment by cash or their own card terminal. The platform never handles money.

## Decision

```mermaid
stateDiagram-v2
  [*] --> placed
  placed --> packed: staff
  packed --> out_for_delivery: staff
  out_for_delivery --> delivered: staff, payment recorded
  placed --> cancelled: customer or staff
  packed --> cancelled: staff
  out_for_delivery --> cancelled: staff, with a reason
  delivered --> [*]
  cancelled --> [*]
```

- Payment is separate from status: `payment_status` and `payment_method`.
- "Delivered" and "paid" are saved together. An order cannot be delivered and unpaid.
- Each change locks the order row, checks the step is allowed and writes an `order_events` row.
- Items can only be reduced, and only before the order goes out.

## Consequences
- Online payment later adds a `payments` table and new payment states. The order steps stay.
- The store carries the risk of unpaid orders. A block list can be added if it becomes a problem.
- The customer sees "placed" and "packed" as "Processing", as in the design.
