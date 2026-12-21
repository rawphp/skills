# Final report

Read before writing the final report.

```text
## Branch ship loop

Branch: <name> vs <base>
Code-review depth: <depth>

### Phase A — maintainability-review
Verdict: Approve | Request changes | Blocked
Rounds: <n>
Simple fixed: <short list or none>
Non-simple (factory issue): <issue URL + status | none>
Left open: <none | list>

### Phase B — release-safe
Kind: library | project | monorepo-mixed
Verdict: Approved | Not approved | Skipped (phase A blocked) | Blocked
Rounds: <n>
Simple fixed: <short list or none>
Non-simple (factory issue): <issue URL + status | none>
Left open: <none | list>

### Ship readiness
READY | NOT READY
One sentence why.

### Commit
<short-sha> — <subject> | none (clean tree) | skipped (unrelated WIP only) | failed: <reason>

### Files touched
- path — why (review finding / release issue / factory issue)
```
```

If READY: branch cleared both gates. If NOT READY: remaining blockers + next human decision (including any open factory issue URLs).

## Failure modes

| Failure | Action |
|---------|--------|
| Sibling skill missing | Stop; install `maintainability-review`, `release-safe`, and (for non-simple) `factory-issue` into the hub |
| Thin evidence (no base, unreadable diff) | Same as release-safe: Not approved / do not invent READY |
| Non-simple treated as simple | Treat as process failure; file it as a factory issue before claiming READY |
| Dual-surface / incomplete cutover left as residual | Request changes until every consumer of the new law matches (agents + lib + docs); same batch wire-or-delete |
| Fix would expand product scope | Stop that item; report as human decision (or file it with `factory-issue` if the user wants it in scope) |
| Tests fail after a simple fix | Fix the regression or revert before the next re-run |
| Open issue or PR already covers the finding paths | Do not file a duplicate. Report NOT READY with that issue/PR; resume after it merges |
| Checkout drifted off review branch | Stop edits/commits; re-checkout review branch if clean, else report |
| Infinite oscillation (fix A breaks B or reverse) | After one cross-phase regression, stop and report conflict |
