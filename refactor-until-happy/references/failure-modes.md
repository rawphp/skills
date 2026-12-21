# Failure modes

Read when a step, worktree, tool or review worker fails in a way the loop in
`SKILL.md` does not cover.

| Failure | Action |
|---------|--------|
| No clear criteria | Draft from architecture map + confirm once; do not edit until set |
| Criteria are only LOC/peels | Reject; re-map dimensions 1–8; redraft |
| Skipped architecture map | Stop; complete baseline before any edit |
| Dirty unrelated tree | Worktree or stop |
| Live-test env won't start | Document blocker; try next-best automated test; if critical paths unverifiable, stop and PR only steps that *were* verified |
| Review subagent unavailable | In-session lenses from `architecture-lenses.md`; note in log |
| Worker edited files or searched outside named paths | Discard return; re-run that lens in-session on the step paths |
| Criterion has no verify command at re-score | Unmet — do not tick from memory |
| Re-score red | New step to fix, or stop with criterion unmet |
| Step too large | Split; commit nothing until a slice is gated |
| Tempted to add a feature | Out of scope — log as follow-up; do not mix |
| Confirm list grew to "nothing is out of scope" | Dual-path / contract / governance / integration-ownership only. New product surfaces stay on the PR as remaining |
| Prior progress file is peel-only | Re-baseline; do not resume blind |
| Progress file lost | Rebuild from git log + reopen criteria; do not invent history |
| Re-invoke after criteria-met / merged PR | Round N+1: re-map + new criteria; do not idle |
| Full suite red outside step files | Record; pass on focused critical-path green; do not fix unrelated debt |
| Foreign files already staged | Unstage before the step commit |
| Review worker hung / wandering | Kill; in-session lens on this step's paths |
| `refactor` branch occupies namespace | Hyphenated `refactor-happy-*` slug or rename first |
| PR base missing on origin | Confirm `remotes/origin/<base>`; ask before pushing a local integration branch |
| Architecture test fatals on `class_exists(Deleted::class)` after removing a PSR-4 class | Composer classmap still points at the removed file — `composer dump-autoload` in the worktree; assert with `class_exists(..., false)` plus `file_exists` |
| Worktree boots the primary checkout's code (`Invalid route action` for branch-only classes) | `vendor` was symlinked from the primary checkout, and Composer's PSR-4 base is the directory that owns `vendor/`. Run `composer install` inside the worktree |
| Worktree with no `.env` trips a production guard in tests or static analysis | It boots as production before the test runner's env applies. Prefix `APP_ENV=testing` on those commands |
| Temporary worktree shares the build dir (`CARGO_TARGET_DIR`): main checkout links stale code, or tests fail NotFound once the worktree is gone | Give each temporary worktree its own build dir. If one was shared, `touch` each member crate's sources (or `cargo clean -p <crate>`) before the next build |
| Test DB shared with concurrent sessions | Create a per-worktree test database and pass `DB_DATABASE`. Do not wipe the shared one while peers run |
| Dual-path handler green, catalog/matrix dump red | Regen the generated catalog and handwritten contract matrix in the same step; live-test those artifacts with the unit |
| Pest `--parallel` over many files fails "Too many arguments" | paratest takes one path | Write a throwaway copy of `phpunit.xml` whose only testsuite lists the files, run `pest -c <copy> --parallel`, delete it before committing |
| Rector dry run reports `phar://<another worktree>/…stub is not a file` | A PHPStan cache in the system temp dir left by a deleted worktree; `--clear-cache` misses it | Run with a private `TMPDIR=/tmp/<run>/tmp` and leave the shared cache alone |
| Dual-path HTTP now returns generic 422/domain_error instead of field errors | Keep the handler throwing the validation type; remap the first-field message in the thin HTTP adapter |
