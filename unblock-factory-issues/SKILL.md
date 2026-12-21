---
name: unblock-factory-issues
description: 'Clear a repo''s factory:stuck and factory:needs-info issues: group stuck ones by the reason the factory gave, salvage the work its t3/* branches already hold, and take each to an open pull request or a closed issue, N workers at a time, handing every PR to babysit-prs; answer each needs-info question and re-ready it. Use for /unblock-factory-issues, "unblock the stuck issues", "find all the stuck issues and fix them", "clear factory:stuck", "answer the needs-info issues", or a /loop over blocked factory issues. Differentiator: orchestrates many blocked issues and stops at an open PR or a re-ready; factory-issue''s unblocking.md is the rule for one issue, babysit-prs takes PRs to merge.'
argument-hint: '[issue numbers | "all"] [--batch 5] [--every 30] [--repo OWNER/REPO]'
---

# Unblock factory issues

You are the lead. You find the stuck and needs-info issues, work out why they are blocked, start one worker per issue, answer their questions, and hand each finished PR to the babysit-prs session. Workers do the building. Nobody here watches CI or merges. The run is a loop of ticks that lasts until the person stops it.

**REQUIRED SUB-SKILLS:** `factory-issue` (its `references/unblocking.md` is the per-issue rule set; follow it, don't restate it), `babysit-prs` (takes every PR from open to merged), and `council` for decisions. Read `references/field-lessons.md` before starting.

## Setup (once)

- Find which factory holds the repo and where its run records live (`factory-issue` step 1).
- Ask the person which session runs babysit-prs, or ask them to start `/babysit-prs`. `ListAgents` shows peer sessions only by random worktree names, so you cannot tell which one it is yourself.
- Make the scratch dir `~/.cache/unblock-<repo>/` (not `/tmp`, which a reboot clears). If it already holds files, a sibling or earlier run owns them: read them and append to `ledger.md` and `followups.md`, never overwrite. It holds:
  - `ledger.md`: one line per issue you have acted on, as `#N <state> <date> <detail>`. The state is one of `worker <name>`, `handed #PR`, `re-readied`, `answered`, `closed`, `blocked #X`, `decision`.
  - `followups.md` (see "Follow-ups").

## The loop

Each tick:

1. After a gap longer than a tick, check `uptime` and that the babysit session still exists before acting: a reboot kills the scheduled wakeup and the babysit pane. **Re-list** the stuck and needs-info labels ("Find and group", "Needs info") and re-read which factory holds the repo, since a factory can pick the repo up or drop it mid-run. Skip an issue the ledger shows with a live worker.
2. **Group** each new issue by its reason. When a new shared cause turns up, tell the person before any worker starts on it ("Shared cause").
3. **Collect** finished workers. Check each PR and hand it off ("Hand off"), answer questions ("Decisions"), and file the follow-ups the workers found ("Follow-ups"). A worker's report can arrive between ticks. Handle it then, and keep the schedule as it is.
4. **Unstick** workers. If a worker has sent nothing for an hour, check its worktree and processes. A worker waiting on a test run it sent to the background never wakes.
5. **Refill** up to `--batch` with the newest issues that have no line in the ledger ("Workers").
6. **Report** what changed this tick ("Reporting"), then schedule the next tick in `--every` minutes. With no interval given, use 15 while a worker runs and 30 when none does: issues go stuck at the factory's run-limit pace, hours apart. Use an interval the person sets, at the start or mid-run, as given.

**The loop never ends on its own. Stop only when the person tells you to.** Always schedule the next tick. Empty lists are not the end: report one line ("no stuck or needs-info issues, watching") and tick again. An issue blocked again after the ledger marked it `re-readied` or `answered` means the fix behind the re-ready did not hold. Name it to the person and keep it out of the factory until they answer: park it with `factory-issue`'s postponed form, since a bare swap back to `factory:proposed` gets re-readied by sibling sessions on the same login.

Never ask the person with a blocking question tool mid-loop: the turn never ends, so no tick fires until they answer. Put the question in the tick report, park that item, and keep ticking. When the person stops the loop, give the final report ("Reporting").

## Find and group

```bash
gh issue list -R O/R --label factory:stuck --state open --limit 300 --json number,title,updatedAt
```

For each issue, pull the factory's reason and the run's last event:

```bash
gh api repos/O/R/issues/N/comments --paginate -q '[.[]|select(.body|test("Reason:"))]|last|.body' | grep -m1 '^Reason:'
```

Read the stuck comment first: it often names the branch outright, and the prefix depends on the factory (`t3/*`, `superset/fac-<N>-<attempt>-<id>`, `fac/<N>-<attempt>`). The run record (`finished`: `outcome`, `reason`, `gate_attempts`, `pr_url`) lives on the machine that ran it. `factory-issue` step 1 says which machine and path. Group the issues by reason:

| Reason | What it usually means |
|---|---|
| `time-limit`, `gate_attempts: 0` | The session built most or all of it and ran out of time before the gate. Workers salvage its `t3/*` branch first. A run with no `session_launched` event never started: that is the could-not-launch row. |
| `gate-retries-used-up` | The gate failed. Run the gate on `origin/main` before blaming the issue: the base may be red. |
| `session-stuck` / no FACTORY-DONE line | Read the session's last output in the stuck comment. Often a question or a machine fault. |
| 429 / credentials cooling down | Concurrency. `unblocking.md` covers it: re-ready one at a time, hours apart. |
| worktree or git timeout | Machine fault. Nothing in the issue is wrong. |
| "the factory could not launch a session" | No session started, so there is no branch to salvage and nothing to build. The provider's error is in the run's `stuck` event (`data.reason`), such as cloud usage used up. Fix the provider, then re-ready them all. No workers, no babysit handoff. |
| Setup or provisioning failure (`cargo: command not found`) | An environment fault, per machine, not per repo: a pass on one machine says nothing about another. Group by the machine id in each run's `claimed` event. Have the person confirm each machine's setup installs the toolchain the repo pins, and re-ready only once every machine that holds the repo has passed setup. |
| "workspace has a terminal with no claude agent in it" | The host's shell, not the issue. The host service opens interactive zsh with a bare PATH, so test it that way: `ssh <host> 'env -i HOME=$HOME USER=$USER PATH=/usr/bin:/bin:/usr/sbin:/sbin zsh -lic "claude --version"'`. A plain `ssh <host> claude -p` works and hides a broken `~/.zshrc` alias. |
| `stopped by hand` | The operator's stop, often fleet-wide (other runs' `stop_requested` in the same seconds). No fault in the issue: re-ready it, per `unblocking.md` for a branch the resume skips. |
| Stopped on a disputed review finding | review-gate reads a ruling only as `settle <id>: <reason>` lines in a comment on the PR, from a login other than the poster; an issue comment does nothing. Post them, settling the open nits the ruling covers too, confirm with review-gate's `pr-state` that each reads settled, then re-ready. |
| Session stopped to wait for a person | The store holds only `session_turn … "question": true`, not the question, and the transcript's host may refuse SSH. Have the worker infer the question from the branch against the criteria and the spec, and carry it to the merger. |

## Shared cause

If most issues share one reason, that is the finding. Tell the person first, with the count and the setting behind it ("59 of 59 hit `limits.minutes: 90` with `gate_attempts: 0`; raising the limit stops new ones"). Hand-finishing clears today's queue. Only the config change stops tomorrow's. Don't change factory config or the repo's `.dw/config.yml` yourself: that needs its own issue or the person's yes. Before filing an issue on the cause, search the factory's own repo for one already filed. Report a cause once. Later ticks that find more issues with the same cause add them to the count.

## Needs info

A `factory:needs-info` issue is a question the factory asked before building; its last factory comment holds it. List them with the same command and `--label factory:needs-info`. `factory-issue`'s `references/editing.md` is the rule set for answering one; follow it, don't restate it.

- Start one research worker per issue, inside `--batch`. Its prompt: read `editing.md`, re-check the question against today's base, and report the question, the options, a recommendation, and the body hunks that fold the answer in. It edits nothing.
- Settle the answer by "Decisions": one the issue, a repo rule or the docs already give, you take; a product or design choice goes to `council`, and the report names it so the person can reverse it.
- Fold the answer into the body as an instructor edit, post the numbered answers comment, then swap `factory:needs-info` for `factory:ready` as its own command. Ledger: `answered`.

## Workers

One worker per issue, `--batch` at a time (default 5, or what the person said). Check `uptime` before each wave. Order newest first: newer bodies are grounded against a base closer to today's.

Pick the worker's model by the stuck reason. Most stuck issues are not stuck because a model could not work them out, so use Fable only where a model has already failed at the task itself:

| Stuck reason | Worker |
|---|---|
| Machine fault, could not launch, 429, criteria format | None: re-ready or edit the issue |
| Time limit with the gate never run | Opus |
| Review cap where each fix exposes a new action, gate retries used up on a real bug, a needs-info question that needs a design call | Fable |
| An Opus worker came back failed or wrong | Fable on the retry |

Leave the worker's effort at its default unless the person asks for a level.

Write the brief once, from `references/worker-brief.md`, into `~/.cache/unblock-<repo>/brief.md`, filling in the repo profile. Start each worker with a short prompt: "Read <brief> and follow it exactly. Your issue: #N (<title>)", plus anything issue-specific (an open PR it must stay clear of, a closed blocker to confirm on main, infra that must not touch AWS). Add its ledger line as you start it.

**Fix the brief, not the workers.** When a worker teaches you something (a branch named `t3/dummy`, a migration dated before main's), edit the brief file. Every later worker gets it for free. Message the running workers only if it changes what they are doing now.

Put issues that edit the same file, or where one blocks the other, on **one** worker in order, stacked when the second needs the first's code. Tell the worker which base each PR targets.

Each worker runs: salvage → triage → build → PR → note on the issue → clean up (details in the brief). Workers never watch CI and never push again once a PR is open.

Before starting a worker on an issue that has a branch or PR, check nobody holds it: `git worktree list | grep <branch>`, live processes in that worktree (`lsof +D <worktree>`), and unpushed commits there. A babysit-prs worker may be mid review loop even when the person says nobody is on it: `git worktree list | grep -E 'rl-pr|babysit'` (its worktree can be `rl-pr<PR>` or `/private/tmp/babysit-wt/<repo>-pr<PR>` on branch `babysit/<PR>`). To name the owning session, take a shell PID in the worktree, then its parent Claude PID, then that process's cwd (`lsof -a -p <pid> -d cwd`), and match it to a `ListAgents` row.

## Hand off

Before handing a PR over, run `gh pr diff N --name-only` and check that it lists only the issue's files. A salvage built from an old branch's tree reverts everything base gained since (one undid a merged 32-file PR). A file outside the issue goes back to the worker.

Leave a hand-finished issue at `factory:stuck` until its PR merges; `Closes #N` closes it. Don't relabel it `factory:pr-open`: with that label the factory can re-claim the issue on a red check and push into the branch babysit-prs is working (Tom, 2026-12-01).

As each PR opens, message the babysit-prs session named at setup. It can be a cmux pane `ListAgents` does not list: when the person gives a cmux ref, hand off with `cmux send --surface surface:N "<handoff>"` then `cmux send-key --surface surface:N enter`, and `cmux read-screen` a few seconds later to confirm it picked the PR up. The person types into that pane too, so gate the send on an empty prompt in the same command, normalising the non-breaking space Claude Code puts after `❯`: `cmux read-screen ... | sed $'s/\xc2\xa0/ /g' | grep -q '^❯ *$' && cmux send ...`. Busy or holding text: wait, never send over it. After the enter, the handoff went only if it sits above the prompt divider and the prompt is empty again; text left in the prompt means send-key enter once the pane is idle, or ask the person to submit it. Say, in one message per PR:

- PR number, issue number, base branch, stacked or not
- shared files with other open PRs, and merge-order traps (a ceiling test, a schema regen, a migration date)
- any "Decision before ready" still open in the issue body, so the merger raises it with the person before merging
- manual steps after merge (a stack deployed by hand)

Never post on a factory PR to hand it off. A comment there can relaunch the factory session.

## Decisions

| A worker asks | You |
|---|---|
| Something the issue, a repo rule or the docs answer | Answer from that text. No council. |
| An operational call (one full local suite run, stack or not) | Decide it yourself, with the machine load in view. |
| A product or design choice the body leaves open | `council`, then act. Unattended or not, note it in the report so the person can reverse it. |
| Issue is too big | Take its proposed split and file the pieces with `factory-issue` as proposed. |

A "Decision before ready" note in a body the person has already marked `factory:ready` is treated as decided, and the PR is built. The caveat still goes to the merger and into your report. `ready` does not settle a merge gate that depends on production state (hours since a deploy, live counts): ask the person before the handoff, and tell babysit-prs to hold the merge at 5/5.

## Follow-ups

Keep a running list in `followups.md`: follow-up bugs workers found, flakes, stale `t3/*` branches safe to delete. A follow-up about the worker's own open PR waits as an open line until that PR merges (its review may fix it first), then is filed only if `origin/main` still has it. File each other follow-up with `factory-issue` in the tick a worker reports it, as `factory:proposed` unless the person says ready (a factory still hitting the shared cause will only add to the stuck pile). Mark it filed in the list. List the branches for the person, and don't delete them yourself.

## Reporting

Each tick: one line per issue that changed ("#N → PR #M, handed to babysit-prs", "#N re-readied", "#N answered and re-readied (council: <choice>)", "#N closed, already on main"), plus any caveat, the next tick's time, and anything waiting on the person. A tick where nothing changed is one line.

When the person stops the loop, give, from the ledger:

- the counts (PRs opened, issues closed as already done, re-readied, needs-info answered, blocked, waiting on a decision)
- the shared cause and the config change that would stop it
- the open decisions that travelled with PRs
- follow-ups filed
- the leftover branches, and every command a permission prompt refused a worker, as one `!` block for the person. Never run a refused command yourself.
