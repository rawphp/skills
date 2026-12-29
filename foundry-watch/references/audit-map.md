# Foundry Subsystem Audit Map

Seed `watch-state.json`'s `audit_queue` from this list (ordered by impact on autonomous throughput and reliability). Always inspect `origin/main` via `git show origin/main:<path>`, never the local working tree.

## High-priority subsystems

1. `crates/foundryd/src/factory/runs/` — run lifecycle state machine (`start`, `building`, `feedback`, `gating/ci`, `gating/reviewing`, `gating/send_back`, `ruling`, `resumed`, `merging`, `release_managing`, `shadow`, `directing`, `answering`, `resume`, `stop`).
2. `crates/foundryd/src/factory/pass.rs` & `placing.rs` & `pressure.rs` — claim scheduling, machine placement, slot/gate limits, pool pressure.
3. `crates/foundryd/src/factory/github/` — GitHub reads/writes, issue cache, PR mergeability checks, Actions run cancellation, rate limits.
4. `crates/foundryd/src/factory/council.rs` — council review seats, shadow council, settle/ruling loops, tool-output confinement.
5. `crates/foundryd/src/factory/queue/` — merge queue ordering, rebase/conflict detection, Release Manager transitions.
6. `crates/foundryd/src/factory/ledger/` — event persistence, secret redaction, revision cache, run listing/summaries, `steps.rs` parsing.
7. `crates/foundryd/src/sessions/` — agent hooks, Claude/Codex/Antigravity/Grok providers, session lifecycle and idle/turn tracking.
8. `crates/foundryd/src/store/` — SQLite schema, migrations, cleanup/pruning, tombstones, record version ordering.
9. `crates/foundryd/src/sync/` — fleet replication (`link.rs`, `ws.rs`), reconnect handling, initial snapshot size.
10. `crates/foundryd/src/api/` — HTTP/SSE endpoints, `/api/state`, `/api/events`, `/api/factory`, `/api/attention`.
11. `crates/foundryd/src/workspaces/` & `terminals.rs` & `crates/foundry-holder/` — PTY/terminal handling, workspace cleanup, worktree locks.
12. `crates/foundryd/src/gateway.rs`, `session_keys.rs`, `secrets.rs`, `update.rs`, `schedule.rs`, `attention.rs`, `digest/` — credentials, self-updates/pruning, unattended work.
13. `web/src/flow/` & `web/src/` — Flow board state, live transitions, selection/peek tracking, terminal header, performance.
14. `.github/workflows/` & `crates/foundryd/tests/` — CI timeouts, flaky contract/integration tests, nextest deadlocks.

## Recurring Foundry bug classes to look for

- **Merge-conflict blind spots:** states where `CONFLICTING` is not checked promptly or waits for an acceptance/CI/review step to finish before sending back to `Building`.
- **Gate/build bounce loops:** repeated `building -> gate -> building` caused by missing context in the gate/acceptance prompt, stale CI runs not cancelled on send-back, or review-round ID reuse tripping `review-no-progress`.
- **Wall-clock vs version ordering:** anything ordering records by timestamps instead of record version (violates Foundry invariant).
- **Slot/gate leaks:** runs that hold a build slot or gate slot while waiting on external state, or fail to release on stop/archive/crash.
- **Unbounded growth:** tombstones in `/api/state` or `/api/events`, unpacked `versions/` directories, in-memory caches, or log/output payloads.
- **Session/hook races:** sending a prompt before a provider finishes its first turn (`NotIdle`), blocking PTY calls (`stty` on `/dev/tty`), or failing to detect a stuck pre-turn session.
- **Secret exposure:** tokens reaching logs, errors, records, setup terminals, or council seats.
