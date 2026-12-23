# Project documents

| Document | Read it for |
| --- | --- |
| [requirements.md](requirements.md) | What the MVP does, what waits, open questions |
| [architecture.md](architecture.md) | Stack, structure, tenancy, security, coding rules |
| [data-model.md](data-model.md) | Tables, constraints, money, VAT and price rules |
| [adr/](adr/README.md) | Why the big choices were made |
| [specs/storefront.md](specs/storefront.md) | How the built shop differs from the HTML designs |
| [specs/admin.md](specs/admin.md) | Store admin, delivery and platform admin pages |
| [implementation-plan.md](implementation-plan.md) | Milestones and tasks, in build order |
| [agents/](agents/) | Rules and workflow for building and reviewing |
| [design/](design/) | HTML designs of the customer pages |

If documents disagree: requirements, then specs, then the designs. Fix the wrong one in the same pull request.

## Way of working

See [agents/WORKFLOW.md](agents/WORKFLOW.md) and [agents/RULES.md](agents/RULES.md). In short: the plan is the overview, and each task becomes a GitHub issue when its brief is written.

To change a decision, see the [decision log](adr/README.md).
