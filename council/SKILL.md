---
name: council
description: 'Put one question to several different models (Claude, Gemini, Grok, GPT and GLMu) and return the position they agree on. Use for council, council of advisors, ask the council, cross-model consensus, or a second opinion from other models on a decision, plan or design. Also use when a skill run with no person in the session (review-gate, review-loop, factory, any headless run) reaches a decision it would otherwise take to the person. Differentiator: separate models called through their own CLIs that must converge — party-mode is personas on one model and keeps them disagreeing.'
argument-hint: "<question or decision>  [--rounds=N]"
---

# Council

You are the chair. You frame the question, carry positions between the seats, and report the result. You do not hold a seat and you do not vote.

Tom has cleared this skill to call Grok from Claude. That exception covers this skill only.

## Seats

`scripts/ask.sh` owns the seats and the command behind each one:

| Seat | Model | Runs as |
|------|-------|---------|
| claude | Claude Fable 5.2 | `ccp` (Tom's proxy wrapper) or `claude`, `--bare` |
| gemini | Gemini 4 Neon | `agy` |
| grok | Grok | `grok` |
| codex | the `model` in `~/.codex/config.toml` (GPT-6.3 Astra on 2026-12-23) | `codex exec`, read-only sandbox, no other user config, MCP or apps |
| glmu | GLM 5.3 via Venice | SSH to `glmu@foundry-w5`, whose login shell is `scripts/glmu-serve` |

Every seat runs under a clean environment with flags that block file writes, shell commands and MCP. Each flag set was checked by asking the seat to write a file and run a command, then looking at the disk. Change a seat's flags only after repeating that check. Claude and Grok have read and web tools only. Gemini and Codex can still start subagents, which hit the same blocks. Known gap: Gemini's `schedule` tool still works, and a scheduled task runs later as a background sidecar that may not carry this run's deny rules. Only the brief's "advise only" lines stop a seat from using it. GLMu has no tools at all, so a brief has to paste any text GLMu needs rather than give file paths.

`scripts/ask.sh --seats` lists what is reachable. Run with every available seat. Codex is always a seat when it is listed: the global "Codex is unavailable" rule does not apply here. Fewer than two seats: stop and tell Tom, because one model is not a council.

## Workflow

Make the run directory somewhere a reboot does not wipe: `RUN=$(mktemp -d ~/.cache/council.XXXX)`. Before each round, check that no other chair is using it (`ps` for `round.sh` or `ask.sh` on that path). If one is, stop and ask Tom which session continues.

### 1. Write the brief

Write `$RUN/brief.md`. The seats see nothing else, so it carries everything: the question, the context a newcomer needs, the constraints, and what a useful answer looks like. End it with these lines:

> You are one advisor answering alone. Give your own answer. Do not consult other models, start subagents or run any skill.
> Advise only. Do not create, edit or delete any file, and do not run commands that change anything.

If the question is too vague to brief, ask Tom one question before spending five model calls on it.

- **Check every fact in the brief before writing it.** When the brief relays another agent's questions, also search the code for an existing record of each item (a gate, a check, a decision). A fact found after round 1 costs a correction note or becomes the whole dispute.
- **Measure first.** When the question rests on a claim a command can check, run that measurement before round 1 and put the result in the brief as labelled evidence. A measurement must change nothing: a refresh, login, rotate or migrate command is never a chair's measurement.
- **Related questions share a brief.** Two questions from the same area go in one brief; one run settles both.

### 2. Run the rounds

```bash
scripts/round.sh "$RUN" 1            # every seat answers the brief
scripts/round.sh "$RUN" 2            # negotiation rounds
scripts/round.sh "$RUN" 4 final      # the last allowed round
```

`round.sh` fixes the roster in `$RUN/seats` at round 1 and asks every seat in parallel. Answers land in `$RUN/rN-<seat>.md`, with one line per seat in `$RUN/rN.status` (exit code, tries, size, and whether the answer has its `POSITION` and `BLOCKING` lines). A seat that fails is retried once; one still failing is dropped for that round. Exit 5 means grok ran without its tool allowlist: it is not retried, and its answer is discarded. If fewer than two seats answered round 1, stop.

For each negotiation round, `round.sh` gives every seat the brief, every seat's latest answer as Advisor 1, 2, 3 (fixed by roster order, models hidden), the seat's own number, and the instruction to end with `POSITION:` and `BLOCKING:` lines. A seat that missed a round keeps its last answer in every later prompt. Advisors are numbered so that lettered options in a brief never clash with them.

Each seat gets `COUNCIL_SEAT_TIMEOUT` seconds (default 900; use 1500 when the brief makes seats read code). With the retry a round can take twice that, so start `round.sh` with the harness's background option and wait for its completion notice. A trailing `&` detaches it and no notice comes. A chair that gets no notices (an agent or teammate run) polls `rN.status` until it has one line per seat. Judge a seat's answer only after its status line exists.

Stop when every seat says `BLOCKING: none` and the `POSITION` lines describe the same recommendation. Otherwise run another round. Stop after 3 negotiation rounds, or the `--rounds` value, whichever Tom set, and pass `final` on the last one. All seats agreeing in round 1 still gets one negotiation round: agreement before anyone has seen an objection is weak.

Pass positions on word for word. `round.sh` does this; do not edit answer files between rounds.

Between rounds, anything the seats should know goes in `$RUN/rN-notes.md` for the coming round N, labelled as evidence or as an owner constraint, never as a vote. Every later round shows all notes so far, so write only what is new. A note built by search-and-replace on last round's text carries stale numbers.

- **A split on something measurable is a prompt to measure, not to negotiate.** Run the read-only check and put the result in the notes. Treat a pass with the same suspicion as a failure: an exit 0 can be a false pass, so read the script, not only its result.
- **When the question is about live PRs or issues**, re-read their state (`gh pr view --json state,isDraft`) before each round.
- **A seat that blocks alone round after round is not noise.** Fix its points or answer them with evidence, and re-ask.
- **Before reporting dissent**, match each `BLOCKING` line to a proposal by its content, not its number. Seats keep blocking proposals their authors already withdrew. Report only what still stands.

**When the chair revises a document between rounds** (iterating a spec to `ready`):

- Freeze the document while a round runs, and read each edited section back before starting the next one. A search-and-replace edit that matched half a line has merged two bullets before.
- When you rewrite a section to answer blockers, list the rules the old section held and check each one survives.
- When an edit adds or moves a test, check which process sets up that test's state.
- Apply a seat's optional notes only when another seat blocks on the same point.
- When one feature keeps reopening across rounds, with each fix drawing a new edge case, stop patching. Propose cutting it and ask the seats only whether the cut is safe.
- From round 3, state the bar in the notes: what this document must decide, and what a later plan can settle.
- Once most seats are ready, send a diff since the last revision and ask only whether anything still blocks, with at least one round still left.

### 3. Report

Lead with the result, then show how it was reached:

```markdown
**Consensus:** <the recommendation> (or **No consensus after N rounds**)

**Why:** <the reasoning the seats converged on, 2-4 bullets>

**What moved:** <who changed position, and the argument that did it>

**Dissent:** <any BLOCKING item still standing, with the seat's reason> (or "none")

Seats: claude, gemini, grok, codex (<model>), glmu. Rounds: N. Transcripts: <$RUN>
```

Name the models in the report. Anonymity was for the seats, not for Tom. When a seat dropped out, say so and how many seats the result rests on: agreement among fewer seats is not a full review. When the rounds run out without agreement, report the majority position and the dissent side by side. Never write a consensus the seats did not reach.

## Unattended runs

A skill running with no person in the session (a factory build, a headless `review-loop`, a scheduled run) calls the council when it reaches a decision its own rules give to the person. The council then decides in Tom's place, inside these limits.

**Before convening.** Check whether the spec, the issue or the code already answers the question. A council costs ten or more model calls, so it is for a real choice between options, not for a fact you can look up.

**What the council may decide.** A choice where every option can be undone with a commit: which fix to apply, which reading of a spec conflict to build, which side of a trade-off to take.

**What stays with Tom.** Deciding that a review finding is wrong or can be waived, merging, deploying, deleting data, spending money, and anything the calling skill names as only the person's. For these, still run the council, then hand over with its recommendation attached. Do not act on it.

**Changes to the workflow:**

- Put the options in the brief, lettered, and ask each seat to pick one and say why. Include "none of these" only when a seat may propose another.
- Ask nobody. A question too vague to brief means hand over. Fewer than two seats means follow the calling skill's own hand-over rule.
- Act only on unanimity. Every seat that answered the final round must start its `POSITION` with the same option letter and end with `BLOCKING: none`, and there must be at least three of them. A seat lost after its retry counts only through its last answer: the run may still act if that answer named the same letter with no `BLOCKING` item. Every other outcome hands over: any seat on another letter or blocking, fewer than three final answers, or a lost seat whose last answer named another letter or blocked. There is no majority rule and no easiest-to-undo fallback.
- Record the decision where Tom will read it first: the pull request or issue comment when there is one, otherwise the run's report. Use the report format above, with the question and the options on top. Write it before acting on the decision.

## Failure modes

| Symptom | Do |
|---------|----|
| A file changed during a round | Stop the council, tell Tom what changed, do not revert it yourself. A seat's flags have stopped working: rerun the write check on that seat |
| `ask.sh` says a seat ran without its tool allowlist | Grok dropped `--tools` because a name in it no longer exists. Fix the list from the tool names grok reports, then rerun the write check |
| A seat's answer has no `POSITION` / `BLOCKING` lines | Ask that seat once more with the instruction repeated; if still missing, treat it as blocking and quote its last paragraph |
| GLMu fails on every call | Check `printf 'Reply with just: OK\n' \| ssh glmu@foundry-w5`. A load spike on w5 has dropped SSH sessions mid-answer |
| Seats agree on wording but mean different things | Treat as not converged and run another round naming the difference |
