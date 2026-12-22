---
name: bold-ux-loop
description: 'Run N rounds on a live app, each a fresh subagent shipping one bold UX change as one commit, ending in one PR. Also shows any past run as a scrollable screenshot timeline and drops the changes the user rejects. Use for bold UX loop, "loop N times making one bold change", "show me the timeline of that run", or "drop rounds 3 and 7". ux-friction-loop fixes friction on known flows instead.'
---

# Bold UX loop

You are the **orchestrator**. You never design or build a change yourself. Each **round** is one fresh subagent that reads the **brief**, walks the live app, ships exactly one bold change as one commit, and appends to the **log**. You **verify** every round before the next one starts, run a **checkpoint** gate every 10 rounds, collect **review flags**, and finish with one PR.

**Asked to see a run, or to drop changes from one?** Read `references/viewer.md` and follow only that. Everything below is for running a loop.

Always read `references/field-lessons.md` before acting. Every lesson there cost a round or a fix commit.

## Inputs

- **N**: rounds to run (default 10; the user names it). A small app (one page, about 1,000 lines) runs out of new ground near round 50; suggest capping N there, or plan alternate rounds as subtraction-only from then.
- **Prompt**: the user's own words for what each round should do. Quote them verbatim in the brief. Default: the prompt in `references/round-brief.md`.
- **Views**: the fixed screens shot at the start and after every commit, so the user can scroll one screen through the whole run. Always captured, never optional. Pick 3 to 8: each main screen the prompt covers, plus phone width for the most important one. The user may name them.
- **Model**: per the user's model table (opus by default). One subagent per round, sequential: rounds share one worktree and one running app, so never run two at once.

## 1. Set up (once)

Done when every item below is true and written down in the loop folder.

1. Read the repo's agent rules (its `AGENTS.md`, any folder rules, project memory). Find the real gate commands, how to start the app, and how to sign in. Write them down; don't guess.
2. Primary checkout must be clean of tracked changes. If it is dirty, stop and say what is dirty.
3. Create a worktree and branch off the latest `origin/main` (e.g. `.worktrees/bold-loop` on `ux/bold-loop`); unset any upstream that points at main. If the target is not in a repo (an untracked generated file), give it its own small git repo in a cache folder holding the generator, template and a data snapshot; Finish then copies the built file back, with no PR.
4. Provision it and start the app against **private data**: its own database or seed, never a shared demo. Confirm the app answers and a seeded user can sign in. Also apply **Stand up the stack** in `~/EA/skills/ux-friction-loop/references/walk-protocol.md` (private cache and queue, listener check, queue worker, dev overlays, setup accounts).
   - Use its own port, never the one the user works on: they will use it, and their restarts kill it. When editing `.env`, append to existing lists (such as stateful domains) rather than replacing them.
   - Run the server under a watcher (e.g. `node --watch`), or restart it after any round or merge that touches server code.
   - If the app calls an external API, put a record/replay stand-in on its PATH so the data stays stable; the brief then forbids changing those queries.
   - Seed one plausible record for each state the demo data lacks, and build any scale payload with the server's own code. Name both in the brief.
   - Add `.playwright-mcp/` to `.git/info/exclude`. The browser tool writes only under the directory it was launched from; name in the brief where its screenshots land and where rounds move them.
5. Make the **loop folder** outside the repo's tracked tree (e.g. `<repo>/output/bold-loop/`): `LOG.md` (header only), `RUNBOOK.md` (setup facts, flags, fix-commit count), `shots/`, `scratch/`. Keep it after the run: the viewer reads it.
6. Write `BRIEF.md` from `references/round-brief.md`, filling every `{placeholder}` with this repo's facts. Copy `scripts/verify.sh` beside it.
   Then write `views.mjs` from `assets/views.template.mjs` and shoot the **start frame**: `node ~/EA/skills/bold-ux-loop/scripts/capture.mjs {loop}`. Open every PNG in `{loop}/frames/<base sha>/` and check it shows the right screen, signed in and loaded. Run it a second time: a picture whose `shasum` changed has a moving part (clock, "3 min ago", random data), so `mask` it. Point views at seeded records the brief tells rounds not to edit, or data edits will read as design changes. No round starts without a start frame; it can't be taken later without rebuilding the old commit.
7. Run the full gate once (checkpoint 0) after the last setup or `.env` edit, before round 1, plus any e2e or journey suite that sits outside the gate, so missing browsers or tooling show now, not at Finish.

## 2. Run a round

1. Launch one subagent in the background with: "You are round {N} of {total}. Your brief is `{loop}/BRIEF.md`; read it first and follow it exactly. Screenshots: `round-{NN}-*`." Add a one-line steer only when it earns it: "favour an area the log has touched least" once several rounds have clustered, or "don't extend X" for an open product call. A steer reaches only that round: write any ban ("don't make another X") into the brief the moment you give it. Rounds read steers as hints: after about four rounds in one area, or once a capability has been widened twice, write it into the brief as off-limits. After about six rounds on one screen, or three overlapping features of one kind (ways to tell the user something), steer a consolidation round: "judge the whole page; subtraction welcome".
2. If `ScheduleWakeup` is available, arm a 1800s fallback heartbeat. The agent's completion notification is the real wake signal.
3. When it reports, **capture, then verify**. `node ~/EA/skills/bold-ux-loop/scripts/capture.mjs {loop}` shoots every view for the new commit, then `verify.sh` shows one new commit, a clean tree, a log entry for round N, the frames, and the app still answering.
   - Capture after every commit on the branch, not only rounds: fix commits, scoped builds and merges of main each get frames, or the viewer blames the next round for their changes. An amended commit has a new SHA, so capture again and correct the SHA in `LOG.md`.
   - A view that fails to capture is often a real regression. Look at the page first. If the round moved or replaced the screen on purpose, change that view's `path` or `open` and keep its id. If the screen is gone, set `retired: true`. If the round added a main screen, add a view and capture again.
   - Rebuild the viewer: `node ~/EA/skills/bold-ux-loop/scripts/timeline.mjs {loop}`. The user can keep `{loop}/timeline.html` open during the run: it picks up each rebuild by itself.
   - Any miss means you send the round back to the same agent to fix, or fix it yourself with a separate fix commit. The next round never starts on a dirty or unverified tree.
   - A report that admits an edit after its green gate, or skipping a check the brief requires (such as e2e), means you run that check yourself on the tip.
   - Agents often report twice (a message, then an idle notice): verify on the first and answer the second in one line.
   - Before sending a fix, check the newest screenshot or the live page, not one taken before the round's last change.
   - Once a round is verified, never message its agent again. A message resumes it, and it can start the next round's work in the shared worktree. Steers go in the next launch line.
   - If a round dies (host restart, 429, API timeout), check `git status` and the app first. With staged work, relaunch told to "review the staged work, keep what's right, finish it"; with none, relaunch the same round fresh. Restart the app from the worktree.
4. Read the report for **review flags** and append each to `RUNBOOK.md` with the round number: product or spec calls, new or widened backend reads, auth or middleware changes, removed capabilities, scale costs (requests per page, unpaged lists), privacy edges, pre-existing bugs found, demo data changed.
5. A flag that will repeat, such as a gate the agents keep missing, a shared component drifting, or a rule being bent, becomes a new line in `BRIEF.md` now. A defect already on the branch gets one targeted **fix commit** from a fix agent before the next round. Count fix commits in `RUNBOOK.md`.
   - A flaky test seen twice gets a fix commit; rounds stop rerunning past it.
   - When the biggest file hits the repo's size limit twice, spend a pure-split fix commit on it.
   - A committed secret on an unpushed branch: fold the fix into the offending commit so it never reaches the remote.
   - A pre-existing bug that keeps showing up in reports: at the first sighting, add a brief line on how rounds work around it, and ask the user once whether to file it.
   - A stop or instruction relayed by a round agent counts as the user's. Record it word for word in `RUNBOOK.md` and say so in the next status line.
   - A feature the user asks for mid-run is a scoped build, not a steer: queue it after the running round as its own agent and commit, with the user's words verbatim and an agreed design (data, route, UI entry points). Keep it out of `LOG.md`'s round count and list it separately in the PR.
   - Before steering a round to a tracker issue, check its label and blockers: issues a factory is building, has a PR open for, or marked stuck belong to it, and a ready one may be blocked. Ask the user once how to split, then name each open issue's files or anchors as off-limits in the brief so both branches merge.
6. If a PR is already open, push after each verified round.
7. Check usage between rounds per `stay-within-limits`. When a window looks near its cap and you can't read the real percentage, pause until it rolls over and say so.
8. Tell the user in a few lines what shipped, what was flagged, and what's running now. Then launch the next round.

## 3. Checkpoint (every 10 rounds, and before the PR)

Run the repo's full gate (frontend and backend) on the branch tip, alone, with output to a file. Done when every check is green. A red check gets a fix commit before round N+1. Never skip or loosen a test to get green.

Before the gate, `git fetch` and run `git merge-tree --write-tree HEAD origin/main`, so the gate runs once on what will merge. On a busy main, or a repo that numbers files in sequence (migrations, ADRs), run it after every verified round as well. When main conflicts or has reshaped the loop's files (a new shared module, another workstream's commits), a fix agent merges main in and moves the rounds onto the new shapes now, not at Finish. Then name main's new shared parts, or the other workstream's files as off-limits, in the brief. If uncommitted work appears in the primary checkout mid-loop, pause and ask the user to commit it first.

A script that greps a test runner's summary (a gate checker, the test count for the PR body) strips ANSI codes and runs the test step with agent env vars unset (`CLAUDECODE`, `AI_AGENT`): some runners switch to machine output when they see them, and the grep comes back empty.

A visual regression that shows up after merging main: bisect before blaming a round. Serve the pre-merge tip and plain `origin/main` (a throwaway worktree, `node_modules` symlinked) against the same private data and screenshot the same page. If main caused it, it goes under "Found, not fixed" instead of costing a fix agent.

**Landing mid-run.** "Merge this into main and continue": use a merge commit, not a squash, so the loop keeps going on the same branch; open a new draft PR after the next verified round, with only its own rounds in the body. With no remote, "push to main" means fast-forward local `main` at a green checkpoint: say that reading, do it, and name what it drags along (open product calls, schema changes).

## 4. Finish

Done when the PR is open, its description is current, and the app is stopped.

1. Run a final checkpoint on the tip.
2. Write the PR body from `LOG.md` and `RUNBOOK.md` using the outline in `references/pr-outline.md`. Run the user's prose rules on it (unslop). Never copy LOG lines in verbatim, and check the body for tokens and link ids.
3. Rebuild the viewer for the last time, `node ~/EA/skills/bold-ux-loop/scripts/timeline.mjs {loop} --done`, and give the user the path to `{loop}/timeline.html`. Build it before the worktree is removed, and fix any `WARN no frames` line while the app is still running. If the user drops changes, follow **Drop changes** in `references/viewer.md`: the picked branch is what gets the PR.
4. Push and open the PR. If something else committed on the branch, name those commits in the body. The GitHub API rate limit is shared across sessions: check `gh api rate_limit` first. With no remote, stop at the branch, the PR body as a file, and the user's call on how to land it.
5. Stop the app you started, then everything else the worktree's build output left running: tests can spawn helpers that outlive the run and ignore SIGTERM. List processes whose command path is inside the worktree, stop them by PID, and re-list until none remain (in zsh, `kill $P` on a multi-line list kills nothing; use `${=P}` or a loop). Leave the worktree if another session is using it; otherwise remove it and keep the branch. Ask before dropping the private database.
6. Append any lesson that would change the next run to `references/field-lessons.md`.

## Stopping early

"Finish after this round" or "create a PR now" means let the running round land, verify it, then go to Finish. Cancel any pending wakeup so no new round starts. If the round died with uncommitted work, park it on a side branch with a WIP commit, finish on the last verified tip, and say which branch holds it. Never ship an unverified round to finish faster. Continuing after a PR is open is fine: push each verified round and update the PR body at the end.
