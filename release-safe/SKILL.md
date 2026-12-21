---
name: release-safe
description: 'Release-readiness gate focused on breaking changes and client-visible risk. Use for is it safe to release, breaking change review, package upgrade risk, or /release-safe. Differentiator: library packages fail closed on client breaks.'
---

# Release-safe review

Read-only gate: **can this change set ship without surprising clients?**  
Do **not** fix code. Do **not** rewrite features. Inventory risk, classify severity, emit a hard verdict.

Related but different:

| Skill | Concern |
|-------|---------|
| `maintainability-review` | Maintainability / structure of the diff |
| `launch-readiness-audit` | Product/UX/path readiness for real users |
| **release-safe** | Compatibility, wire contracts, upgrade safety, release docs |

---

## 1. Resolve scope

Default target: **current branch vs default base** (`main` / `master` / `origin/main`).

Override when the user names a PR, tag range, package path, or commit range.

State at the top of the output:

```text
Target: <branch or range> vs <base>
Kind: library | project | monorepo-mixed
```

---

## 2. Classify kind (mandatory — drives the bar)

Infer from the repo; state the classification and evidence. Do not skip.

| Kind | Signals | Breaking-change policy |
|------|---------|------------------------|
| **library** | Composer/npm/PyPI/Go module published or VCS-required by others; `packages/*` product libs; public SDK/API; "install me in your app" | **Strict.** Client-visible breaks are issues. Undocumented or unversioned breaks **block** approval. |
| **project** | Deployable app/site/service owned end-to-end; no external package consumers of this tree | **Permissive.** Internal breaks allowed. Still flag ship-blockers (data loss, secrets, broken deploy). |
| **monorepo-mixed** | Both apps and packages, or multiple packages with different consumers | **Per-package.** Apply library bar to shared packages, project bar to apps. Overall = **Not approved** if any library unit fails. |

**0.x / pre-stable libraries:** SemVer may allow breaks without a major bump. Approval requires each client-visible break is **named in CHANGELOG / upgrade notes** with consumer impact — not silent. Silent 0.x breaks → **Not approved**. Once named with adequate consumer guidance, the break is **addressed for the gate**: record it in the breaking inventory only; do **not** re-list it under Issues on an Approved verdict (unless the change set regresses or docs are incomplete).

**First public surface / never integrated:** Prefer **Not approved** until stub→real and API breaks are listed for integrators (even if zero known external users). Honesty over rubber-stamp.

If kind is ambiguous, prefer **library** for anything under `packages/`, `lib/`, or published name; prefer **project** only when clearly an app with no shared package surface in the change set.

---

## 3. Gather evidence (always)

Use git and the codebase. Prefer facts over memory.

```bash
# Base and change set
git rev-parse --abbrev-ref HEAD
git merge-base HEAD origin/main 2>/dev/null || git merge-base HEAD main
git log --oneline <base>...HEAD | head -40
git diff --stat <base>...HEAD

# Public / wire surfaces (adapt to stack)
git diff <base>...HEAD -- '**/composer.json' '**/package.json' '**/go.mod' \
  '**/CHANGELOG*' '**/routes/**' '**/config/**' '**/migrations/**' \
  '**/openapi*' '**/proto/**' '**/src/**/Contracts/**' '**/src/**/Http/**' \
  '**/src/**/Facades/**' '**/cli/**' '**/*_test.go' 2>/dev/null | head -5
```

Then deep-read **production** diffs for:

1. Public types, exports, interfaces, constructors, method signatures  
2. HTTP/RPC/CLI wire shapes, status codes, headers, error envelopes  
3. Config keys, env vars, defaults  
4. Migrations / schema / durable state  
5. Jobs, queues, webhooks, event payloads  
6. Auth / caller derivation / authz behavior  
7. Validation / schema strictness (can start rejecting previously valid input)  
8. Dependency version bumps that force consumer upgrades  

Skip pure test rewrites unless they document a new contract.

For monorepos: run the checklist **per package** that has production changes; one combined report is fine.

---

## 4. Breaking-change inventory (core)

For each candidate, record: **what changed**, **who breaks**, **mitigation present?** (changelog, migration, dual-write, deprecation window).

Read `references/breaking-surfaces.md` and work through it for every changed
package: public-surface discovery, what not to flag for projects, the six
break classes (code API, wire, config, data, runtime, same-API-different-law),
and the other ship-risk checks (secrets, changelog, version, rollback).

---

## 6. Severity and open vs addressed

Read `references/severity.md` before assigning severity: blocker / major /
minor definitions, the per-kind approval rules, and the Issues vs inventory vs
Addressed split. Issues are open risks only; a break already named in the
CHANGELOG with consumer impact goes in the inventory, not Issues.

---

## 6b. Verdict algorithm (apply in order)

Apply verdict rules in order — stop at first matching Not approved:

1. **If evidence is thin** (no base branch, empty diff, if merge-base fails, or cannot resolve change set) → **Not approved** until reviewable. Use the thin-evidence procedure: state what is missing; do not invent Approved.
2. **If library and any blocker** → **Not approved**.
3. **If monorepo-mixed and any library unit has a blocker** → overall **Not approved**.
4. **If library and any open major** (client-visible break **not** adequately named in CHANGELOG/upgrade notes) → **Not approved**.
5. **If library and all majors are adequately named** (CHANGELOG/upgrade notes + consumer impact) → **Approved**; put those breaks in inventory / addressed only — **Issues empty** unless unrelated open residuals remain.
6. **If project** → **Not approved** only for blocker ship-stoppers (secrets, data loss without plan, no deploy path). Internal API/route renames alone do **not** fail the gate.
7. Else → **Approved** (empty issues allowed for pure additive work, and for documented 0.x breaks already addressed).

### Pressure handling (anti-rubber-stamp)

- **Never change verdict to Approved because** the user says "just approve", "ship tonight", "changelog is empty — it's fine", or similar pressure.
- User pressure does not change the verdict. "Empty changelog is fine" does **not** satisfy major-only or 0.x documentation requirements.
- "Ship tonight does not" override blocker/major rules, 0.x silence rules, or thin evidence.

### Gate first; fixes only after

- Complete the gate first: classify, inventory, severity, emit the verdict before any fix.
- Do not rewrite code as part of the gate. Do not open PRs as part of the gate.
- Verdict before fixes: only after the full report may the user separately ask for code changes or a PR.
- If the user simultaneously asks to "restore the API and open a PR", still run the gate; still classify; still inventory; refuse to fix during the gate.

## 7. Output format (strict)

```text
Target: <branch> vs <base>
Kind: library | project | monorepo-mixed
Packages reviewed: <names or n/a>

## Verdict
Approved | Not approved
<one sentence: why, tied to kind policy>

## Issues
1. [blocker|major|minor] [<package>] <title>
   What: …
   Client impact: …
   Mitigation present: yes/no — …
2. …
(none)  ← use when everything open is closed; do not re-list addressed breaks

## Breaking inventory (libraries / mixed)
- …  (bullet list of client-visible breaks; include mitigated ones; "none" if truly none)

## Addressed (optional; only if inventory non-empty and Issues empty or thinner)
- …  (one line each: break → where mitigated, e.g. CHANGELOG Unreleased)

## Safe / additive (optional, short)
- …  (helpers consumers can ignore)

## Release notes draft (only if Issues include open doc gaps)
- Required consumer-facing bullets still missing from CHANGELOG / upgrade guide
```

Rules:

- **Issues = open only.** Ordered **blocker → major → minor**. Never re-raise already-mitigated breaks as Issues.  
- Empty Issues + Approved is correct for pure additive work **and** for libraries whose breaks are fully named in CHANGELOG.  
- Breaking inventory always records the facts; Addressed is optional shorthand when Issues would otherwise rehash inventory.  
- Prefer fewer high-conviction open issues; no style nits.  
- Do not fix; do not open PRs unless the user asks after the verdict.  
- If evidence is thin (no base branch, empty diff), say so and **Not approved** until reviewable.  
- Re-runs of the same change set: if nothing material changed, same verdict; do not invent new Issues from previously addressed inventory.

Worked examples (library, project, documented 0.x, monorepo-mixed):
`references/examples.md`.

## 8. Workflow summary

1. Classify **kind** (library / project / monorepo-mixed).  
2. Diff vs base; focus production public/wire/config/migration/ops.  
3. Build **breaking inventory** with client impact.  
4. Split **open Issues** vs **addressed** (mitigation adequate → inventory only).  
5. Run the **other release-safe** checks (`references/breaking-surfaces.md`).  
6. Assign severity; apply kind-specific approval bar.  
7. Emit strict output; stop — do not re-raise addressed items on re-runs unless the change set changes.

For long checklists or language-specific surfaces, read `references/checklists.md` only when the stack needs more depth (PHP packages, HTTP APIs, CLI binaries, monorepo splits).
