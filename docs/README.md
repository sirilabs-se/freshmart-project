# Project documents

| Document | Read it for |
| --- | --- |
| [requirements.md](requirements.md) | What the MVP does, what waits, open questions |
| [architecture.md](architecture.md) | Stack, structure, tenancy, security, coding rules |
| [data-model.md](data-model.md) | Tables, constraints, money, VAT and price rules |
| [adr/](adr/) | Why the big choices were made |
| [specs/storefront.md](specs/storefront.md) | How the built shop differs from the HTML designs |
| [specs/admin.md](specs/admin.md) | Store admin, delivery and platform admin pages |
| [implementation-plan.md](implementation-plan.md) | Milestones and tasks, in build order |
| [design/](design/) | HTML designs of the customer pages |

If documents disagree: requirements, then specs, then the designs. Fix the wrong one in the same pull request.

## Way of working

1. Build one task from the plan at a time, in order, on a branch from `main`.
2. Open one pull request per task. Name the task and the requirement ids (such as `ORD-3`) in it.
3. The pull request is reviewed against the task's "Done when" list. Findings are fixed on the same branch.
4. After merging, tick the task in the plan.
5. A change to an accepted ADR needs a new ADR that replaces it.
