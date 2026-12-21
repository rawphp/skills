# Review traps (maintainability-review)

## Unfinished cutover

A new store on the write/drain path that is only `delete()`d after compact/commit is unfinished unless compact/read actually reads the body. Cite both call-sites. Tests that only assert the row is gone do not prove the store is live.

Same miss when a mint/insert happens on start and the redeem/read endpoint returns empty or unused. The row existing is not a live contract.

Daemon/helper variant: tests that name the production join (`Add` then `MarkAlive`, parser X is the stream) do not prove the daemon calls those helpers. Cite the `cmd/` / supervisor call-site. Isolation tests plus an unused helper are incomplete cutover, not a residual sibling verb.

## Integration of similar tickets

When the range is an integration of similar tickets, treat cross-file clones as in-scope spaghetti even if no single commit introduced the whole mess. Each commit can look local (one widget, one spec) while the branch is N copy-paste REQs plus a late shared helper that the early files never adopted. Ask whether the last extracted helper should have absorbed the earlier copies.

## New worker plus HTTP plane

When a new client/daemon lands next to an existing HTTP plane, list the machine-facing endpoints first, then check each one has a live client call and a live read of the result. Fail incomplete joins before local style. A start-only loop plus a full route table is unfinished cutover, not a missing feature list. A method that only the fake implements does not belong on the production interface.

When a pull/ack path uses an allowlist to strip secrets, diff that list against the writer keys in the same pass. Writer-side tests that extra keys are stored, plus pull tests that the allowlist is closed, can both stay green while the live reader never sees the fields. Complete the allowlist or delete the writes.

## Paste recipe is not the extracted helper

An integration of similar tickets that ends with a docs "Copy this" block and/or a source-scan test table over N files, while production still has N copies of the same overlay, did not extract a helper — it documented the clone. The thing that should have absorbed earlier copies is one stylesheet or the shared primitive. Treat a paste recipe or per-file source-scan table as evidence of unabsorbed clones, not as the simplification.
