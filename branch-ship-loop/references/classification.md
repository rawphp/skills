# Fix classification detail

Read when classifying a finding the Simple / Non-simple lists in SKILL.md do not settle, and before re-reviewing after a structural extract.

## Classification speed (portable)

| Finding class | Usually |
|---------------|---------|
| Missing CHANGELOG / one-line restore / sticky flag / display regression / executable-bit probe | **simple** |
| Duplicated presentational chrome with existing view tests as AC | **simple** — extract the wrapper inline. Do not file an issue |
| Dual-surface or incomplete cutover when domain/store already owns the behavior | **simple** — add only missing tokens to existing copies, or delete dead wire. Do not invent a new process/worker/binary |
| Type landed outside a plan-named package | **simple** — move type + tests + call-sites. New package design or import-cycle = **non-simple** |
| Restricted-role / capability DENY | **simple** — inventory every mutation and sibling of that class (not sample list/show GETs); wrap + matrix + inventory test |
| Test-file call-site classifier (300+ line brace scanner) | **simple** — file allowlist + forbid elsewhere; do not extract the parser |
| Review judo that would add or remove listeners on an existing event | **residual** — do not file a factory issue |
| Peer-package vendor/dep patch locked by tests on the consuming branch | **residual** — do not file an issue; do not block READY. Fix the peer, then bump |
| Sibling verbs a first slice does not call yet | **residual** — do not file an issue "finish the protocol". Write-without-read of an existing helper is incomplete cutover (simple, wire-or-delete), not residual |
| User-named upcoming-churn spec (its Files table + named wire/copy) | **residual** — do not A3 or file issues for those paths. Gate the remainder. READY this pass does not ship-clear the deferred spec |
| New pure module + tests + multi-handler rewire of a status/lifecycle machine | **non-simple** (factory issue) |
| Auth, schema, dual-write, multi-approach API restore | **non-simple** |

## After a structural extract (re-review)

Approve when previously untested branch soup is gone into a pure unit-tested module and visible regressions are fixed. Do **not** re-block on “component still multi-duty” if side-effect glue is thin (bind / arm timer / dispatch only).

## Release-safe kind notes (B3)

Do not invent CHANGELOG debt for app-owned SPA chrome unless that package publishes externally. Do name Unreleased consumer impact for a **published agent/binary or library** wire change, package migrations, and runtime cache/index law — even when public types look additive. Before treating CHANGELOG mitigation as adequate, compare the section heading to `git tag` / the base tip. If that version is already tagged, put new consumer bullets under Unreleased. Do not append to the tagged section. A prior READY that filed notes in the tagged section is still open until they move.
