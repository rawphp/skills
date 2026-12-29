---
name: foundry-watch
description: 'Watch a live Foundry fleet on a recurring loop, catch bugs and throughput bottlenecks, audit subsystems against origin/main, and file factory:ready issues on original-solutions/foundry. Use for /foundry-watch, "watch the foundry", "monitor foundry for bugs", or a /loop over Foundry fleet health and stuck runs. Differentiator: monitors live Foundry telemetry and files buildable Foundry issues; unblock-factory-issues clears blocked issues, babysit-prs drives PRs to merge, session-friction-scan audits do-work.io transcripts.'
---

# Foundry Watch

Continuously monitor a live Foundry fleet on a recurring cadence, catch bugs and throughput bottlenecks from live telemetry and systematic code audits, and file grounded, buildable issues on `original-solutions/foundry`.

Always read [references/field-lessons.md](references/field-lessons.md) if it exists before starting. For the subsystem audit queue and high-value bug classes, read [references/audit-map.md](references/audit-map.md). For SQLite/`gh`/sandbox quirks, read [references/gotchas.md](references/gotchas.md). For filing every issue, load and follow the `factory-issue` skill.

## Focus priorities

Prioritize issues that directly improve autonomous throughput and reliability:

1. **Stuck work and loops** — `building -> gate -> building` loops, `factory:stuck`, `factory:needs-info`, acceptance rejections, `review-no-progress`, `review-rounds-spent`, stalled sessions.
2. **Fast merge-conflict detection and clearing** — conflicting PRs detected immediately (across `pr-open`, gating, acceptance, CI wait, and review) and moved straight to `Building` to resolve.
3. **5/5 merge-ready throughput** — anything blocking or slowing PRs from reaching CI-green + 5/5 review + merge (wasted CI runs, flaky tests, slow timeouts, unnecessary send-backs, slot/gate contention).
4. **Fleet and daemon health** — offline/lagging machines, acting coordinator instability, `/api/attention` items, daemon RSS growth, disk/version pruning, log errors or panics.
5. **Proactive opportunities** — reliability, performance, and Flow UX improvements grounded in `origin/main` or raised by the user during the session.

## Non-negotiable guardrails

- **Issues only — never edit Foundry source code directly** and never modify the local Foundry git checkout. Inspect code read-only via `git fetch origin --quiet` and `git show origin/main:<path>`.
- **SQLite is strictly read-only:** always open `~/.local/share/foundry/store.sqlite` with URI mode `?mode=ro`.
- **Never print secrets, tokens, or credentials** from logs, configs, or API responses.
- **No unverified filings:** every candidate bug or improvement must be confirmed against current `origin/main`, open/closed GitHub issues, and open PRs before filing.
- **Default label policy:** follow `factory-issue` — create as `factory:proposed` + `type:<type>` (unassigned), verify labels and blockers, then promote to `factory:ready` in its own standalone `gh issue edit` command (unless the user asked to keep issues `factory:proposed`).

## State check (run once at session start)

```bash
SKILL_DIR="${FOUNDRY_WATCH_SKILL_DIR:-$HOME/.agents/skills/foundry-watch}"
python3 "$SKILL_DIR/scripts/telemetry.py" --check
gh api user --jq .login
gh api repos/original-solutions/foundry --jq .permissions.push
```

Confirm:
- Local `foundryd` is reachable on `http://127.0.0.1:7433` (or note the exact failure if offline).
- `~/.local/share/foundry/store.sqlite` exists and opens read-only.
- `gh` is authenticated as a login listed in `factory.instructors` with push permission (`true`) on `original-solutions/foundry`.

If any check fails, report the exact blocker before starting the loop.

## Loop setup

1. **Initialize a durable state file** (`watch-state.json`) in your session scratch directory (never inside the Foundry repo):

```json
{
  "last_check_utc": "<current ISO-8601 UTC>",
  "last_log_bytes": 0,
  "auto_ready": true,
  "repo": "original-solutions/foundry",
  "local_checkout": "/Users/tomkaczocha/EA/projects/foundry",
  "filed_issues": [],
  "audited_clean": [],
  "audit_queue": []
}
```

Seed `audit_queue` from [references/audit-map.md](references/audit-map.md).

2. **Schedule the recurring tick** (default every 15 minutes, `*/15 * * * *`):
   - In an agent with a built-in scheduler (`schedule` tool, Claude `/loop`, or Hermes cron), register one recurring 15-minute task whose prompt tells the next tick where `watch-state.json` lives and to execute the **Per-tick workflow** below.
   - For external clocks or headless setups, read `agent-self-scheduling`.
   - Never create duplicate schedules; check existing tasks before creating one.

## Per-tick workflow

Run these 6 steps in order on every tick. Advance `watch-state.json` only after step 5 completes cleanly.

### 1. Collect live telemetry

```bash
SKILL_DIR="${FOUNDRY_WATCH_SKILL_DIR:-$HOME/.agents/skills/foundry-watch}"
python3 "$SKILL_DIR/scripts/telemetry.py" \
  --since "<last_check_utc>" \
  --log-offset "<last_log_bytes>" \
  --repo "original-solutions/foundry" \
  --checkout "/Users/tomkaczocha/EA/projects/foundry"
```

The script outputs one JSON object with:
- `daemon`: local `foundryd` PIDs and RSS (KB), plus `log_size`, `log_reset`, and `log_notable` (warnings/errors/panics/stuck/conflict/timeout lines since `log_offset`).
- `fleet`: acting coordinator ID, online machine count, per-machine version/online/status.
- `attention`: current `/api/attention` items.
- `projects`: active runs, queued `ready` items (with waiting/blocked reasons), `feedback_waiting`, and recent `stuck` outcomes per Foundry project.
- `run_events`: all `run_event` rows in `store.sqlite` with `$.body.ts >= --since`, plus flagged anomalies (`stuck`, `failed`, `needs-info`, `gate_sent_back`, `conflict`, `review-no-progress`, `review-rounds-spent`, `gate_cleanup_failed`).
- `github`: open PRs on `original-solutions/foundry` (draft/mergeable/failing or stalled CI checks) and recently updated issues.
- `checked_at_utc`: timestamp to persist on tick completion.

### 2. Triage live anomalies first

Before doing any proactive code audit, investigate every live anomaly surfaced in step 1:
- Any `/api/attention` item or `stuck` / `needs-info` run across any watched project.
- Any run looping `building -> gate -> building` (`gate_attempt >= 3` or repeated `gate_sent_back`).
- Any PR with `mergeable == "CONFLICTING"` that is not immediately moving back to `Building`.
- Any CI job failing repeatedly, timing out, or stalling (flaky test, deadlock, runner limit).
- Any daemon RSS spike, offline machine, version skew, or new log error/panic.

Trace the root cause directly in `origin/main` (`git show origin/main:<file>`) and the run's full `run_event` history in `store.sqlite`. Separate real Foundry bugs from external/project issues or expected sandbox boundaries.

### 3. Track open filed issues

Check every open issue in `watch-state.json`'s `filed_issues`:
- Note stage transitions (`factory:ready` -> `factory:building` -> `factory:pr-open` -> merged/closed).
- If a filed issue gets `factory:stuck` or `factory:needs-info`, diagnose why (spec gap vs Foundry bug) and report clearly to the user.

### 4. Audit one unexamined subsystem

When live triage is clear (or after handling live anomalies), pop the next unexamined area from `audit_queue` (see [references/audit-map.md](references/audit-map.md)):
- Fetch `origin/main` read-only and read the module's production code (not just tests).
- Check against the priority lens: failure modes, race conditions, unbounded growth, dropped edge cases on conflicts/retries/cancellations, error swallowing, and test reliability.
- Record audited-clean modules in `audited_clean` so future ticks do not re-audit them unless live telemetry points back to them.

### 5. Verify and file buildable issues

For each genuine bug or improvement found in steps 2 or 4:
1. **Verify against `origin/main`:** confirm the defect still exists on `origin/main` right now.
2. **De-duplicate:** search open and closed issues and open PRs on `original-solutions/foundry` (`gh issue list -R original-solutions/foundry --state all --search "..."` and `gh pr list`). If an open PR already fixes it, note it instead of filing.
3. **Follow `factory-issue` strictly:**
   - Write the 4-heading body (`## Outcome`, `## Acceptance criteria`, `## Depends on`, `## Notes`) to a scratch file, with single-line `- [ ]` criteria and exact file/symbol anchors on `origin/main`.
   - Create with `--label factory:proposed --label type:<type>` (no assignee).
   - Verify URL, labels, `assignees: []`, and `blocked_by` links.
   - If `auto_ready` is `true`, swap to `factory:ready` in its own standalone `gh issue edit <N> -R original-solutions/foundry --remove-label factory:proposed --add-label factory:ready` command and verify labels read back.
   - Append the filed issue to `filed_issues` in `watch-state.json`.

### 6. Persist state and report concisely

Update `watch-state.json` (`last_check_utc`, `last_log_bytes`, `filed_issues`, `audited_clean`, `audit_queue`) only after all steps succeed.

Post a concise tick update:
- **Clean tick (nothing broken, nothing filed):** 4–6 bullet summary (fleet/daemon health, filed issues in flight, active run count, subsystem audited clean, next audit target).
- **Anomaly or new filing:** lead with what broke or was filed (clickable issue/PR URLs, root cause in 1–2 lines, labels/blockers/login per `factory-issue`), then the brief fleet summary.

## Failure modes

| Failure | Handling |
|---------|----------|
| Local `foundryd` HTTP API unreachable | Fall back to read-only `store.sqlite` + `foundryd.log` + `gh`, and report `foundryd` unreachable immediately |
| `foundryd.log` rotated/truncated (`log_size < last_log_bytes`) | `telemetry.py` resets offset to `0` (`log_reset: true`); persist new `log_size` |
| `store.sqlite` locked transiently | Retry read-only query once with short backoff; never open read-write |
| `gh` rate limit or GraphQL error | Use REST endpoints per `factory-issue/references/github.md`; do not advance `last_check_utc` past unchecked GitHub state if critical |
| Candidate bug already fixed on `origin/main` or in an open PR | Skip filing; record the covering PR/commit in the tick summary |
| Local checkout is dirty or behind `origin/main` | Ignore working tree completely; always read `origin/main` via `git show` after `git fetch origin --quiet` |

## Done (per tick)

- Live telemetry collected and all anomalies triaged
- Open filed issues checked and updated
- At least one subsystem audited (or live incident fully investigated)
- Every confirmed bug/improvement filed and verified per `factory-issue`
- `watch-state.json` advanced and concise report posted
