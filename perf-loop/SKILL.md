---
name: perf-loop
description: 'Profile a codebase end-to-end, build a repeatable release benchmark harness on main, and eliminate bottlenecks across its runtime surfaces via stacked draft PRs until each category hits the target speedup (default 5x). Use for perf loop, speed up this app, benchmark and optimize, or /perf-loop. Differentiator: stacked root-cause PRs backed by release benchmarks; improvement-matrix-loop explores general ideas, ease-of-change audits maintainability.'
argument-hint: "[--target 5x] [--surfaces a,b,c] [--yolo]"
---

# Perf Loop

Profile a codebase end-to-end, lock in a repeatable release/production benchmark baseline on `main`, and eliminate bottlenecks one root cause at a time via stacked draft PRs until every benchmarked hotspot category hits the target speedup (default **5x**) — or hits a proven OS/hardware floor or trade-off that needs human input.

Always read `references/field-lessons.md` before acting if it exists.

## Non-Negotiable Rules

1. **Measure release builds, never debug.** Compile and bundle with the repo's production/release profile before timing.
2. **Deterministic local fixtures only.** Use local repos, in-memory/local servers, and fake agents/mocks. Spend zero paid API calls, LLM tokens, or cloud credits.
3. **One root-cause fix per stacked draft PR.** Branch `perf/00-benchmark-harness` off `main`, then `perf/01-<slug>` off `perf/00-...`, each opened with `gh pr create --draft --base <prev-branch>`. Never merge.
4. **Tests first.** Write a failing unit or regression test locking correctness and the optimized path before editing production code.
5. **Respect repo invariants.** Follow `AGENTS.md` / `CLAUDE.md`, existing ADRs, comment/lint/formatting rules, wire-compatibility rules, secret-hygiene rules, and commit/PR conventions. Never add dependencies, break wire/API contracts, or create/edit ADRs without pausing to ask.
6. **Zero benchmark gaming.** Keep datasets, correctness assertions, durability guarantees (e.g. `fsync` / SQLite `synchronous = FULL`), and freshness/spec rules intact. Never delete, skip, weaken, or narrow existing tests.
7. **Prove floors before stopping.** If a benchmark resists speedup, isolate the raw OS/hardware floor with a minimal zero-app reproducer. When `target_p50 < floor_p50`, pause and report the measured floor instead of hacking around it.

## State Check (run first)

```bash
git status -s
git rev-parse --abbrev-ref HEAD
gh auth status
```

Confirm:
- Clean working tree on the default branch (if dirty with unrelated WIP, stop or isolate in a fresh `git worktree` — never mix foreign diffs).
- `gh` can push and open draft PRs against `origin`.

## Step 1. Discover Repo Contract & Surfaces

Read the repo's source-of-truth files before touching code:
- Agent/project rules: `AGENTS.md`, `CLAUDE.md`, `.dw/config.yml`, CI workflows (`.github/workflows/*`).
- Package manifests: `Cargo.toml`, `package.json`, `pyproject.toml`, `composer.json`, `go.mod`, etc.
- Governing ADRs: before editing any file later, check which ADRs govern it (e.g. `grep -l '<path>' docs/adr/*.md`) and read each.

Identify and record:
1. **Runtime surfaces** (typically 2–4 distinct areas, e.g. Web/UI rendering, streaming/I/O, API/DB/sync, CLI/workspace/startup).
2. **Release build command** (e.g. `cargo build --release --locked`, `npm run build`).
3. **Fast iteration test command** (targeted unit/module tests + typecheck/lint).
4. **Full gate command** (exact lint, format, build, and full test suite required before opening a PR).

**Confirm scope** (skip only with `--yolo` or when running unattended inside `/goal`):

```markdown
## Perf loop — confirm scope

- **Target speedup:** 5x (p50 vs `main`)
- **Surfaces:** <list of 2–4 surfaces and key operations>
- **Release build:** `<cmd>`
- **Full gate:** `<cmd>`

I will start with `perf/00-benchmark-harness` off `main`, then stack one draft PR per root-cause fix until every category hits target or a trade-off/floor needs input. Reply **yes** / adjust / cancel.
```

## Step 2. Checkpoint 0 — Benchmark Harness & `main` Baseline

Create `perf/00-benchmark-harness` off `main`:

```bash
git checkout -b perf/00-benchmark-harness main
```

1. **Profile each surface first** (inspect hot paths or run quick timings; use parallel read-only subagents if the codebase is large) so every benchmark measures a real bottleneck, not synthetic trivia.
2. **Build one repeatable runner** (e.g. `perf/run.mjs` or `perf/run.py`) supporting:
   - `--only <id>` (run one benchmark during iteration)
   - `--baseline <path>` (compare against recorded `main` baseline)
   - `--out <path>` (write structured JSON)
3. **Benchmark hygiene**:
   - Run against release/production builds.
   - Include warmup iterations excluded from samples.
   - Record per benchmark: `id`, `surface`, `unit`, `iterations`, `p50_ms`, `p95_ms`, `mean_ms`, `min_ms`, `max_ms`, `samples_ms`, plus `branch` and `commit`.
   - Print a markdown comparison table (`Benchmark | Surface | p50 | p95 | vs Prev | vs Main`).
4. **Verify reproducibility**: run the suite on `main` and commit the recorded baseline (`perf/baseline-main.json`).
5. **Run the full gate**, commit, push, and open draft PR #0:

```bash
git push -u origin perf/00-benchmark-harness
gh pr create --draft --base main \
  --title "perf: add repeatable full-stack benchmark harness and main baseline" \
  --body "<harness overview + recorded baseline table + full gate verification>"
```

**Completion criterion:** `perf/00-benchmark-harness` is green on the full gate, `perf/baseline-main.json` is committed, and the draft PR is open.

## Step 3. Optimization Loop (Stacked Draft PRs)

Repeat while any benchmarked category has `p50_speedup < target` and has not hit a proven floor or trade-off:

1. **Pick the single highest-impact remaining bottleneck.** Prefer the worst-ratio category or the one blocking an entire surface.
2. **Branch off the previous `perf/` branch**:
   ```bash
   git checkout -b perf/NN-<short-slug>
   ```
3. **Measure before editing.** Break down the benchmark's p50 into sub-timings (e.g. lock wait, serialization, SQL queries, subprocess spawns, layout thrash, fsync) so the fix targets the real dominant cost.
   - If the dominant cost looks like an OS or hardware limit, run a standalone zero-app reproducer to measure the physical floor. If `target_p50 < floor_p50`, stop optimizing that category and record the floor for Step 4 / human decision.
4. **Tests first.** Write a failing unit or regression test proving the bug/bottleneck or locking the optimized invariant. Run it to confirm it fails for the right reason.
5. **Implement one cohesive root-cause fix.** Avoid unrelated refactors. Regenerate any generated artifacts/baselines the repo requires (wire types, comment baselines, etc.).
6. **Iterate fast** with the targeted test command + `--only <benchmark>` against a release build.
7. **Run the full gate** + release benchmark run (`--only <changed>` or full suite, compared against `--baseline perf/baseline-main.json` and the previous PR's saved JSON).
   - Confirm zero regressions, clean diff (`git status -s`), and passing repo guard tests (lint, clippy, no-comments, module graph, doctests, web checks).
8. **Commit, push, and open a stacked draft PR**:
   ```bash
   git push -u origin perf/NN-<short-slug>
   gh pr create --draft --base <prev-branch> \
     --title "perf(<area>): <concise root-cause fix>" \
     --body "<summary + root cause + before/after table vs prev PR and vs main + validation>"
   ```
9. **Log checkpoint progress** in chat: PR #, target surface, before/after p50 & p95, cumulative speedup vs `main`.

### Pause & Ask Conditions

Stop the loop and ask the user before proceeding if a fix requires:
- A new third-party dependency
- A wire protocol or breaking public API change
- A durability, consistency, or UX trade-off
- Creating or modifying an ADR
- Accepting a measured OS/hardware floor that prevents reaching the target multiplier

## Step 4. Final Verification & Plain-English Report

Once every benchmark hits the target speedup (or remaining categories hit proven floors/trade-offs):

1. Run the **complete release benchmark suite** end-to-end on the tip branch against `perf/baseline-main.json` on a quiet machine.
2. Present a clear, human-readable report:
   - **Combined impact**: total time across all benchmarks (`Before → After`, % reduction, overall multiplier) and per-surface rollups.
   - **Plain-English Before/After bars**: describe each benchmark by what the user actually waits for, with proportional Before (`░`) vs After (`█`) bars, `Before → After ms`, speedup multiplier, and any `*` OS/hardware floor breakdown.
   - **Stacked PR table**: PR #, branch, base, surface, status, and root-cause summary.
3. If any category stopped at a proven floor or needs a trade-off decision, present concise numbered options and wait for the user's choice.

## Using With `/goal`

For an unattended overnight run, compose with `goal-loop`: emit a `/goal` contract pointing at this skill with the repo's exact read-first files, full gate command, target multiplier, and stop condition.

## Failure Modes

| Symptom | Action |
|---|---|
| Benchmarks swing >10% between runs | Close heavy background load, increase warmup/sample iterations, pin deterministic fixture seeds; never cherry-pick a single lucky sample |
| A fix passes targeted tests but breaks an integration/fleet test | Root-cause the invariant violation (cache staleness, external DB writers, cancellation granularity, canonical ordering); never weaken the test |
| Repo lint/guard test rejects comments, module cycles, or generated drift | Fix structurally (e.g. type erasure for cycles, regenerate files, update comment baseline) rather than bypassing checks |
| Benchmark stalls above target despite minimal app overhead | Write a zero-app OS/hardware reproducer to measure the physical floor; report exact floor vs app overhead and ask the user |
| `gh` push/PR creation fails | Commit locally on the stacked branch and hand back exact `git push` and `gh pr create --draft --base ...` commands |
