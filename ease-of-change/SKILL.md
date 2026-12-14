---
name: ease-of-change
description: 'Measure how costly a repo is to change (PEI, churn×LOC hotspots), then optionally peel one hotspot into a PR. Use for ease of change, PEI, hotspot report, or god files. architecture-analyst is the best-practice audit.'
argument-hint: "test|fix [--out <dir>] [--days 90] [--path <repo>] [--max 1]"

---

# Ease of Change

Measure how hard a codebase is to change (**test**), then raise PEI by peeling one
hotspot at a time (**fix**). Works on any git repo; stack-agnostic.

## Actions

| Action | Purpose | Writes code? |
|--------|---------|--------------|
| **test** | Baseline PEI, hotspots, HTML report | No |
| **fix** | Branch → peel hotspot → re-test → **PR** (required) | Yes |

If the user does not specify an action, run **test** first and stop. Only run **fix**
when they ask to fix, peel, improve PEI, or pass `fix`.

```text
/ease-of-change test
/ease-of-change fix
/ease-of-change test --days 90 --out docs/reports
/ease-of-change fix --max 1
```

---

## Shared setup (both actions)

1. Resolve repo root: `--path` if given, else current workspace git root.
2. Confirm git works: `git rev-parse --show-toplevel`.
3. Skill dir: directory containing this `SKILL.md` (or hub symlink target).
4. Load detail only when needed:
   - Catalog + rubrics → `references/catalog.md`
   - Floors / ceilings → `references/scorecard.md`
   - fix procedure → `references/fix.md`
5. Default output dir: `<repo>/docs/reports/` (create if missing). Override with `--out`.
6. Default churn window: **90 days** (`--days`).

---

## Action: test

**Goal:** Produce a reproducible baseline. No production code changes.

### Steps

1. **Run hotspot measure script** (deterministic):

```bash
python3 "<skill-dir>/scripts/measure_hotspots.py" \
  --repo "<repo-root>" \
  --days 90 \
  --out "<out-dir>"
```

Artifacts written:

| File | Contents |
|------|----------|
| `ease-of-change-hotspots.json` | Raw rows, god files, meta |
| `ease-of-change-hotspots.html` | Interactive report |

2. **Score PEI** using `references/catalog.md`:
   - Map recent real commits (and, if sparse, last 90d domain commits) to C1–C10.
   - Score Locality / Discoverability / Contracts / Verification / Risk (1–5 each).
   - Compute unweighted PEI and weighted PEI (C2, C4, C5, C6, C7, C10 ×2).

3. **Time feedback probes** (best-effort; skip if no runner):
   - Prefer project-local: one unit/arch file, one feature/domain file, one frontend test.
   - Record wall times in the scorecard. Do not run the full suite unless asked.

4. **Compare to floors** in `references/scorecard.md` (weighted PEI floor **3.5**).

5. **Chat summary only** (do not dump full HTML):

```text
PEI: X.X  |  weighted: Y.Y  |  band: Easy|Acceptable|Painful|Frozen
vs floor 3.5 weighted: ABOVE | BELOW by Z
Top 5 production hotspots (path · score · churn · LOC)
Top 3 investments (one line each)
Report: <out-dir>/ease-of-change-hotspots.html
```

6. End with status line per project recap convention if required.

### test failure modes

| Failure | Response |
|---------|----------|
| Not a git repo | Stop; ask for a valid path |
| Script error | Print stderr; fix path/python; retry once |
| No commits in window | Widen `--days` or report empty churn honestly |
| No test runner | Score PEI from structure + git only; note verification dimension as estimated |

---

## Action: fix

**Goal:** Raise PEI by reducing **one** production hotspot (or a tightly related set if
one extract requires it). Then re-run measure, show delta, and **always ship via branch + PR**.

### Hard rules

1. **Branch + PR is mandatory.** A fix is incomplete until a PR exists on the remote.
   Never leave peel work only on a dirty worktree or local-only commits.
2. **One peel per invocation** unless `--max N` (default 1, max 3). One PR can cover
   up to N peels when `--max` is set; still one branch.
3. Prefer **production code** over tests. Tests may move with the peel; do not “fix” by
   deleting coverage.
4. Prefer peels that improve **Locality** without changing product behavior
   (extract, thin controller, split god view/service, unify one inconsistent pattern).
5. Follow the **host repo’s** conventions (AGENTS.md / existing patterns). Do not impose
   a foreign architecture.
6. **Verify with focused tests** for touched code. Full suite only at end of task if the
   project requires it.
7. **Commit** with a conventional message (e.g. `refactor:` / `perf:`) after green focused
   tests. No co-author trailers unless the repo requires them.
8. Do **not** merge the PR unless the user explicitly asks.

### Steps

Follow [references/fix.md](references/fix.md) before the first edit: baseline check,
target pick, branch, peel plan, verify, re-measure, commit, PR, report, plus the
anti-patterns and when to stop and hand back.

---

## Output locations

```text
<out-dir>/
  ease-of-change-hotspots.html
  ease-of-change-hotspots.json
```

Optional PEI notes (if you write them): `<out-dir>/ease-of-change-pei.md`

---

## Relationship to other skills

| Need | Use instead / also |
|------|--------------------|
| Broad Laravel/Vue best-practice audit | `architecture-analyst` |
| Intended vs implemented permissions | `intended-vs-implemented` |
| Ship docs set | `shipping-artifacts` |
| Autonomous backlog peels | File each peel with `factory-issue` after **test** ranks targets |

This skill owns **change cost** (PEI + hotspots + peel loop), not full architecture taste.
