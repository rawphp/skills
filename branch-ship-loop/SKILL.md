---
name: branch-ship-loop
description: 'Make a branch ship-ready by looping maintainability-review and release-safe until both pass, fixing findings on the branch. Use for "make this branch shippable", pre-merge gate, review-and-release-safe, or /branch-ship-loop. Differentiator: fix loops on the branch, not observe-only review or product launch audit.'
---

# Branch ship loop

Get the **current branch** (or a named branch) to a shippable bar:

1. **Code review** → fix findings → re-review until **Approve**
2. **Release-safe** → fix open issues → re-gate until **Approved**

Do not stop after a single pass. Do not ship a half-fixed branch.

## Related skills (compose — do not re-implement)

| Skill | Role here |
|-------|-----------|
| `maintainability-review` | Maintainability / structure gate (depth light \| medium \| deep) |
| `release-safe` | Compatibility / breaking-change / ship-risk gate (read-only method) |
| `factory-issue` | Files each **non-simple** fix as a factory issue |
| `factory-build` | Builds that issue in this session, only when the user says to fix it here |
| **this skill** | Orchestrates gates, classifies fix complexity, applies simple fixes, files the rest |

Load full instructions when each phase starts:

```text
maintainability-review   → ~/.agents/skills/maintainability-review/SKILL.md (or ~/EA/skills/maintainability-review)
release-safe  → ~/.agents/skills/release-safe/SKILL.md (or ~/EA/skills/release-safe)
factory-issue → ~/.agents/skills/factory-issue/SKILL.md
```

**Always read** [references/field-lessons.md](references/field-lessons.md) before acting when it has pending lessons. Append only skill-**process** that passes the global one gate + write test (re-assert branch, tip-relative findings, path-filtered commit, classify defaults) — not product/stack fix cookbooks. **Transferable ≠ skill-process.**

## Hard rules

1. **Stay on the branch under review.** Default: current `HEAD` branch. Override only if the user names a branch; check it out only if clean or the user confirmed discarding/moving WIP.
2. **Re-assert branch on the critical path.** Before A3/B3 edits and before the completion commit: `git rev-parse --abbrev-ref HEAD` must match the branch under review. Preconditions are not sticky — parallel agents/worktrees can switch a shared checkout. If drifted: `git checkout <review-branch>` only if clean, else stop and report. Immediately before each A3/B3 edit, `git status` + `git diff` the finding paths. If the tree already contains the intended shrink/delete, keep it and only fill gaps. Do not revert aligned concurrent work.
3. **Finding classification is tip-relative.** On long/deep passes, before filing a factory issue: re-check open finding paths on **current HEAD** (and closed issues / merged PRs). If the work already landed, re-run the gate phase — do not file a second issue. A prior READY/Approve on this branch is not evidence a cutover is done — re-check every helper/call-site of the old flag/contract before Approve. If cited paths still match a residual named on a closed Issue and the production join is unchanged, keep it residual — do not file it. Re-open only when a helper or call-site of that law changed after the residual was written.
4. **Target = branch vs default base** (`origin/main` / `main` / `origin/master`). Same base as `maintainability-review` and `release-safe`.
5. **Review/gate first, then fix.** Never "fix while reviewing." Emit the full phase report, then fix open items, then re-run the phase.
6. **Only fix findings from that phase.** No drive-by refactors, no feature work, no unrelated cleanups.
7. **Simple vs non-simple (mandatory).** Classify every open finding/issue before editing. Simple → fix inline. **Not simple → file it as a factory issue** (see [Non-simple fixes](#non-simple-fixes)). Never half-do a hard fix ad-hoc "to save time."
8. **Preserve behavior** for maintainability-review fixes unless a release-safe issue requires a deliberate contract restore (then document it).
9. **No force-push, no merge, no deploy.** Do not push or open a PR unless the user asked. When `factory-build` runs here, **its** commit/worktree/PR conventions apply. For simple inline fixes and any other uncommitted work this loop produced, **commit at run completion** (rule 12). On a **hot integration tip** receiving parallel merges, commit simple fixes as soon as they are green — do not wait only for the end completion commit (re-diff HEAD after each merge).
10. **Cap loops.** Default **max 3 rounds** per phase. If still failing after 3, stop with a blocked report (do not thrash).
11. **Unfixable = stop and report.** Needs product decision, missing credentials, secrets already published, intentional break the user wants to keep without docs — list it; do not invent policy.
12. **Commit on completion when this loop fixed anything.** If review/gate found issues and this run applied fixes (simple inline and/or leftover uncommitted deltas), end the run with a git commit of those changes. Do not leave ship-loop fixes uncommitted for the user. Completion commit is **path-filtered** — never “everything currently staged.” Procedure: [references/completion-commit.md](references/completion-commit.md).

## Preconditions

```bash
git rev-parse --is-inside-work-tree
git rev-parse --abbrev-ref HEAD
git status --porcelain
# base (prefer origin/main, else main, else origin/master)
git merge-base HEAD origin/main 2>/dev/null || git merge-base HEAD main 2>/dev/null || true
git log --oneline "$(git merge-base HEAD origin/main 2>/dev/null || git merge-base HEAD main)..HEAD" | head -20
git diff --stat "$(git merge-base HEAD origin/main 2>/dev/null || git merge-base HEAD main)..HEAD"
```

| State | Action |
|-------|--------|
| Not a git repo | Stop |
| Empty diff vs base | Report clean; skip both phases or note nothing to gate |
| Dirty tree with unrelated WIP | Prefer fixing only branch-related paths; never clobber foreign WIP. Ask once if ambiguous |
| Detached HEAD | Ask to name a branch or create one before continuing |

State `Branch`, `Base` and `Depth (maintainability-review)` at the top of every user-facing report. Depth: user `light` / `medium` / `deep` (or synonyms from `maintainability-review`); else **medium**.

## Fix classification (before any edit)

For each open finding (Phase A) or open Issue (Phase B), label **simple** or **non-simple**. When mixed, fix all simple items first (one batch), then file **one factory issue per non-simple item** (or one issue for tightly related items that share one design).

### Simple (inline fix allowed)

All of the following must hold:

- Fix is **local and obvious** — roughly one small edit surface (often one file, or a few mechanical touch points)
- **No new abstraction**, redesign, or multi-module ownership change
- Behavior/contract intent is already clear from the gate (e.g. add CHANGELOG bullets, restore a renamed export alias, delete a committed secret string, fix a typo in a public message, add a missing upgrade note)
- You could explain the entire fix in **one short paragraph** without design options

Examples that stay simple: CHANGELOG/upgrade-note fill-in; document a named 0.x break; one-line signature restore; env example key rename; remove accidental `.env` content from a tracked file; tiny pure rename with mechanical call-site updates already listed; dual-surface lag when the domain authority already owns the behavior (project a chip, pass actor, wire-or-delete dead helper); incomplete-cutover leftovers (dead exports, twin types, leftover 1-object helpers); allowlist a call-site classifier instead of extracting a mini-parser.

Finding classes that are usually simple, non-simple or residual, and the re-review bar after a structural extract: [references/classification.md](references/classification.md). Read it when the lists here do not settle a finding.

### Non-simple (factory issue required)

Any of the following → **non-simple**:

- Structural / maintainability work the review blocked on (decompose file, untangle spaghetti, re-layer, real code-judo)
- API/wire restore or dual-support that needs a design choice (deprecation window vs hard restore, dual-write shape, adapter boundary)
- Migrations, schema, durable state, jobs/queues, auth semantics
- Multi-file behavior change with non-obvious acceptance criteria
- Ambiguous product impact or more than one plausible approach
- Would need tests designed/rewritten as part of proving the fix
- You are unsure which approach is correct

**When in doubt → non-simple.** Prefer a factory issue over a clever ad-hoc patch.

## Non-simple fixes

For each non-simple item (or tightly related cluster):

1. **Re-verify tip-relative** (rule 3). An open issue or PR already covering the paths → link it, do not file a duplicate.
2. **File it with `factory-issue`.** The body carries: source gate (`maintainability-review` / `release-safe`), branch + base, the finding text (severity, client impact, missing mitigation), hard constraints (preserve required behaviour unless it is an intentional contract restore; no drive-by scope), and the acceptance criterion "re-running the originating gate phase clears this item". Add a `## Base` heading naming the review branch when that branch is on `origin`.
3. **Build it here only when the user said to fix it here:** run `factory-build` on that issue in this session, then re-run the originating phase (A1 or B1). Otherwise the item stays open: report the issue URL and NOT READY.

Do not claim READY while a non-simple item is open.

## Phase A — Code review + fix

### A1. Review

1. Read `maintainability-review/SKILL.md` fully.
2. Run that skill's process on **this branch vs base** at the resolved depth. If `git diff --stat` is presentational-only (class tokens, scoped CSS) and ≤3 files, emit A1 from the orchestrator HEAD walk — do not spawn. Deep still applies the deep bar; it does not require a subagent.
3. Capture the full output (Findings + Verdict: **Approve** | **Request changes**).
4. **Orchestrator owns the A1 verdict.** A review-subagent report is evidence, not the phase verdict. Map it through the `maintainability-review` bar before A2: re-open cited paths and drop false claims; product/UX nits are residual unless that gate owns them. Before classifying or filing, confirm the cited lines changed vs base — unchanged pre-existing soup is residual; do not file it. Subagent “Approve with conditions” is **Request changes** only if a surviving finding is a real blocker for that depth. Do not A3 nits or false claims.
5. **Bound the A1 wait.** Omit `model` (inherit parent) or use a slug the host listed. Do not retry a rejected slug. No findings document → kill the subagent and emit A1 from the orchestrator HEAD walk. Do not skip A3 because the reviewer never returned. Kill immediately if the reviewer starts `web_fetch` on a local `base...HEAD` git review. A small diff still on turn 1 after ~60 local reads is wandering — kill then.

### A2. Branch

| Verdict | Action |
|---------|--------|
| **Approve** (or no material findings) | Proceed to Phase B |
| **Request changes** / open findings | Classify + fix (A3), then re-run A1. Count as one round |

### A3. Fix maintainability-review findings

1. Classify each open finding: **simple** | **non-simple**.
2. State the classification in the turn (one line per finding).
3. **Simple:** fix inline. Priority: regressions → boundary/type contracts → local structure. Prefer smallest change; keep required behavior identical. Before swapping two mutually exclusive contract signals, re-read the consumer's current transition table on HEAD. If a landed test already names one as fail, keep it. Do not swap the two signals to complete the other.
4. **Non-simple:** run [Non-simple fixes](#non-simple-fixes) for that finding (or cluster). Do **not** patch it ad hoc.
5. After the fix batch (inline and/or factory build), re-run **A1**. Round counter: increment on each full A1→A3 cycle. At 3 failures → **Blocked (maintainability-review)** and stop before Phase B unless the user says continue.

## Phase B — Release-safe + fix

Only start after Phase A is **Approve** (or empty/clean pass).

### B1. Gate

1. Read `release-safe/SKILL.md` fully.
2. Run that skill's **read-only** gate on the same branch vs base.
3. Capture the strict report: Kind, Verdict (**Approved** | **Not approved**), Issues (open only), Breaking inventory.

Do **not** fix during B1. Complete the gate first (per release-safe).

### B2. Branch

| Verdict | Action |
|---------|--------|
| **Approved** and Issues empty (or only non-blocking noise already closed) | Done — final report |
| **Not approved** or open Issues | Classify + fix (B3), then re-run B1. Count as one round |

### B3. Fix release-safe open issues

1. Classify each open Issue: **simple** | **non-simple**.
2. State the classification (severity + simple/non-simple).

| Severity | Default |
|----------|---------|
| **blocker** | Must clear. Simple → inline mitigation/docs/restore. Non-simple → factory issue |
| **major** | Same; library docs-only mitigations may be **simple** if only CHANGELOG/upgrade notes are missing |
| **minor** | Fix if cheap/simple; otherwise residual only if kind policy allows Approved with empty Issues |

3. **Simple:** apply the obvious remediation (CHANGELOG bullets with consumer impact, restore export, remove secret from tree, etc.). Prefer mitigation that matches **kind** (library vs project vs monorepo-mixed).
4. **Monorepo / kind notes:** read the release-safe kind notes in [references/classification.md](references/classification.md) before treating a CHANGELOG mitigation as adequate.
5. **Non-simple:** [Non-simple fixes](#non-simple-fixes). Typical non-simple release items: dual-write/migration design, public API reshape, auth/default flips with real runtime risk.
6. Do not rubber-stamp: do not drop Issues without real fix or adequate mitigation.
7. After the batch, re-run **B1**. Max 3 rounds. Still failing → **Blocked (release-safe)**.

## Completion commit and final report

After the final re-gate (or stop/blocked), commit this loop's fixes per [references/completion-commit.md](references/completion-commit.md), then write the final report from [references/report.md](references/report.md) (template and failure modes). Read both before this step.

## Stop conditions

| Condition | Result |
|-----------|--------|
| A Approve + B Approved | **READY** → completion commit if needed → final report |
| Empty diff vs base | READY (nothing to gate); note it; no commit |
| Max rounds on A or B | **NOT READY** — blocked report; still completion-commit any fixes already applied |
| Unfixable open issue | **NOT READY** — list decision needed; still commit applied fixes |
| Non-simple item filed, not built here | **NOT READY** until that issue merges or user drops the finding; still commit applied simple fixes |
| User cancels mid-loop | Stop; completion-commit applied fixes unless user said discard; report partial progress |

## Out of scope

- Product/UX launch audit (`launch-readiness-audit`)
- Full-site SEO, copy, or marketing polish
- Deploy, tag, or publish to registries
- Opening PRs / merging unless the user explicitly asks after READY
- Replacing `maintainability-review` or `release-safe` with a weaker homemade checklist

## Invocation

`/branch-ship-loop [light|medium|deep] [--branch <name>] [--max-rounds N]` — depth for maintainability-review (default medium), branch if not checked out, rounds per phase (default 3).
