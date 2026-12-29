# Foundry Watch Operational Gotchas

Read before running ad-hoc SQLite queries, git lookups, or `gh` commands against Foundry.

- **SQLite `factory_records` schema:** columns are `(kind, id, owner, version, record)`. For `kind = 'run_event'`, event timestamps live at `json_extract(record, '$.body.ts')` (nested under `body`), not top-level `$.ts`. Always connect with URI `file:<path>?mode=ro`.
- **`foundryd.log` rotation/truncation:** when `foundryd` restarts or updates, the log can shrink below `last_log_bytes`. Always check `size < last_log_bytes` and reset the offset (handled automatically by `scripts/telemetry.py`).
- **Always read `origin/main`, never the local working tree:** the local checkout can sit behind `origin/main` or on another branch. Run `git fetch origin --quiet` and inspect files with `git show origin/main:<path>`.
- **Check `AGENTS.md` and `docs/adr/` before drafting criteria:** Foundry enforces strict invariants (`docs/adr/0001-no-code-comments.md`, `*_SINCE` protocol constants, generated web files via `FOUNDRY_BLESS=1`, pinned `--flow-*` CSS tokens in `tokens.test.ts`). Cite relevant constraints in `## Notes` so builds do not bounce at gate.
- **`gh issue view` flags:** never combine `--comments` and `--json` in a single `gh issue view` call (they conflict).
- **Standalone `factory:ready` swap:** always run `gh issue edit <N> -R original-solutions/foundry --remove-label factory:proposed --add-label factory:ready` as its own standalone command, never chained with link/delete/other writes.
- **Single-line `- [ ]` criteria:** keep every acceptance criterion on a single `- [ ]` checkbox line under `## Acceptance criteria` so automated parsers and acceptance sessions read the full contract unambiguously.
- **Distinguish expected sandbox refusals from bugs:** inside a factory build session, worktree internals and Claude credentials are intentionally restricted by the sandbox; a user/agent running `/review-gate` inside a build terminal hitting read-only `.git/worktrees` is expected isolation, not a Foundry bug.
