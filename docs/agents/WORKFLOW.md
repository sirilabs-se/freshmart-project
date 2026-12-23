# Workflow

| Role | Does |
| --- | --- |
| Owner | Decides, opens issues, merges |
| Planner and reviewer | Writes briefs and documents, reviews pull requests |
| Implementer | Builds one issue at a time, fixes review findings |

The [plan](../implementation-plan.md) is the overview: all tasks and their order. **GitHub Issues hold the tasks being worked on.** Progress is tracked only there; the plan is never ticked off.

## One task

1. **Brief.** The planner writes a brief for the next task in the plan. It becomes a GitHub issue, titled `0.1 Project setup`. Briefs are written one or two tasks ahead, not all at once.
2. **Build.** The implementer reads the issue and what it links to, makes a branch from `main` and builds it.
3. **Check.** `npm run verify` and the build pass. If the same problem still fails after a few tries, stop and explain.
4. **Pull request.** The text says what was done, how to try it, how each "Done when" point was checked, any SHOULD rule not followed and why, and work noticed but left out. It contains `Closes #<issue>`.
5. **Review.** Against the brief and the checklist in the plan. The reviewer runs `verify`, changes nothing, and lists findings with the most serious first: Must fix, Should fix, Nice to have, Question. A broken MUST is always Must fix.
6. **Fix** on the same branch. Answer each finding: fixed, or why not.
7. **Merge.** The owner squash-merges, which closes the issue.

If a task changes how something works, the documents change in the same pull request. The last task of a milestone also updates `STATUS.md`.

## Brief

```markdown
## Goal
One or two sentences, with requirement ids.

## Read first
Links to the parts of the documents that matter.

## Do
- …

## Not now
- …

## Done when
- [ ] …
```
