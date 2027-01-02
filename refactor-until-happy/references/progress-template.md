# Refactor until happy — progress

| Field | Value |
|-------|--------|
| **Project** | |
| **Repo** | |
| **Branch** | `refactor/` |
| **Superseded branches** | <old branch, and the branch that replaced it> |
| **Started** | YYYY-MM-DD |
| **Scope** | |
| **max_steps** | 12 |
| **Live-test command** | |
| **Critical paths** | |
| **Push / PR** | allowed \| withheld by the user |
| **Review mode** | subagent \| in-session |
| **Fan-out** | auto (max 4 judgment workers) |

## Goal (one paragraph)

<!-- Why this refactor exists; what pain it removes — product/design pain, not "files too big" alone -->

## Why this work

<!-- The problem, its evidence, and the runners-up with why they lost -->

## Architecture map (baseline)

<!-- Fill from references/architecture-dimensions.md. Concise tables/bullets. -->

### Product / application design

-

### Domains / bounded contexts

| Domain | Owns | Must not own |
|--------|------|--------------|
| | | |

### Functional designs (critical flows)

| Flow | Choke point / owner | Dual-path risk? |
|------|---------------------|-----------------|
| | | |

### Logical modules and contracts

| Module | Public surface | Forbidden imports from outside |
|--------|----------------|--------------------------------|
| | | |

### Integrations

| Integration | Owner package | Trust / dual-path notes |
|-------------|---------------|-------------------------|
| | | |

### Runtime surfaces / topology

-

### Data ownership

-

### Cross-cutting governance

-

### Internal structure (secondary only)

<!-- Hotspots only if they hide multi-domain or multi-flow law. LOC is not a goal. -->

-

### Intended vs implemented (top gaps)

| Gap | Severity | Candidate criterion? |
|-----|----------|----------------------|
| | high/med/low | yes/no |

## Happiness criteria

<!-- Must be checkable. Each row needs a lens + verify command. LOC peels only as sub-checks under a design criterion. -->

| ID | Criterion | Dimension | Lens | Verify command | Guard test? | Status |
|----|-----------|-----------|------|----------------|-------------|--------|
| C1 | | | contract/flow/… | `rg` / test command | yes/deferred | pending |
| C2 | | | | | | pending |
| C3 | | | | | | pending |

## Step backlog

| # | Step | Dimension | Lens | Seam | Success check | Status |
|---|------|-----------|------|------|---------------|--------|
| 1 | | domain/contract/… | | | | pending |
| 2 | | | | | | pending |
| 3 | | | | | | pending |

## Steps completed

### Step 1 — `<title>`

| | |
|--|--|
| **Commit** | `sha` (the new one after a rebase or cherry-pick) |
| **Shipped in** | PR number, once the commit is pushed to it |
| **Dimension** | which architecture aspect this moved |
| **Lenses** | always-on + <selected> |
| **Fan-out** | N workers collected \| in-session fallback |
| **Live-test** | pass/fail — commands + summary |
| **Autoreview** | clean \| fixed N must-fix \| deferred nits |
| **Criteria moved** | which verify commands passed this step |

Notes:

-

<!-- Repeat Step N blocks as you go -->

## Behavior changes (bug fixes only)

| Before | After | Reason and evidence | Commit | Test |
|--------|-------|---------------------|--------|------|

## Deferred nits / follow-ups

-
-

## Blockers

-
-

## Next step

<!-- Exact next action for a fresh session -->

## Stop re-score

<!-- Re-run every verify command. Do not tick from the step log. -->

| ID | Verify command / lens | Result | Evidence |
|----|----------------------|--------|----------|
| C1 | | pass/fail | |
| C2 | | | |
| C3 | | | |

## Stop

| | |
|--|--|
| **Reason** | criteria-met \| nothing-worth-doing \| max-steps \| blocked \| budget \| other |
| **PR** | url |
| **Criteria met** | N/M (from re-score) |
