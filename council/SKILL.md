---
name: council
description: 'Put one question to several different models (Claude, Gemini, Grok, GLMu, and Sol when reachable) and return the position they agree on. Use for council, council of advisors, ask the council, cross-model consensus, or a second opinion from other models on a decision, plan or design. Also use when a skill run with no person in the session (review-gate, review-loop, factory, any headless run) reaches a decision it would otherwise take to the person. Differentiator: separate models called through their own CLIs that must converge — party-mode is personas on one model and keeps them disagreeing.'
argument-hint: "<question or decision>  [--rounds=N]"
---

# Council

You are the chair. You frame the question, carry positions between the seats, and report the result. You do not hold a seat and you do not vote.

Tom has cleared this skill to call Grok from Claude. That exception covers this skill only.

## Seats

`scripts/ask.sh` owns the seat list and the command behind each one. Check what is reachable first:

```bash
scripts/ask.sh --seats
# claude available
# gemini available
# grok available
# sol unavailable
# glmu available
```

GLMu is GLM 5.3 through the Hermes agent on foundry-w5: `scripts/glmu` sends the prompt over SSH to `root@foundry-w5`, because the Venice key only accepts that machine's IP. It has web search and no file access, so its brief must paste any text it needs rather than give file paths. `--seats` only checks that `glmu` is on PATH; if w5 is down the call fails and the seat drops like any other.

Run the council with every available seat. Fewer than two available: stop and tell Tom, because one model is not a council.

## Workflow

Work in a fresh run directory: `RUN=$(mktemp -d /tmp/council.XXXX)`.

### 1. Write the brief

Write `$RUN/brief.md`. The seats see nothing else, so it carries everything: the question, the context a newcomer needs (paste the relevant text or give file paths they can read), the constraints, and what a useful answer looks like. End it with these lines:

> You are one advisor answering alone. Give your own answer. Do not consult other models, start subagents or run any skill.
> Advise only. Do not create, edit or delete any file, and do not run commands that change anything.

The seats run with permission prompts off and can load this skill themselves, so those lines are what keeps them read-only and answering in one pass. Never leave them out. `ask.sh` also refuses to run inside a seat (exit 4), which stops a seat convening its own council.

If the question is too vague to brief, ask Tom one question before spending three model calls on it.

- **Check every fact in the brief before writing it.** When the brief relays another agent's questions, also search the code for an existing record of each item (a gate, a check, a decision). A fact found after round 1 costs a correction note or becomes the whole dispute.
- **Measure first.** When the question rests on a claim a command can check (pass counts, whether two edits conflict, where a gate runs), start that read-only measurement before round 1 and put the result in the brief as labelled evidence.
- **Related questions share a brief.** Two questions from the same area of the code go in one brief; one run settles both.

### 2. Round 1: independent positions

Ask every available seat in parallel, one Bash call per seat in a single message, each with a 10 minute timeout. When the brief makes each seat read hundreds of KB, run each call in the background instead. Write prompt text with the Write tool, never inline in `bash -c '...'` (an apostrophe breaks it). If you loop over seats, do it in a `bash` script file: the chair's shell may be zsh, whose arrays start at 1 and silently drop a seat. macOS `/bin/bash` is 3.2 and has no `declare -A`, so map seat to letter with a `case` function.

```bash
scripts/ask.sh claude "$RUN/brief.md" > "$RUN/r1-claude.md" 2> "$RUN/r1-claude.err"
```

No seat sees another seat's answer in this round.

Exit 3 means the seat is unavailable: drop it. Any other failure: retry once, then drop it and say so in the report. If fewer than two seats answered, stop.

A seat's output file stays at 0 bytes until the seat finishes. Judge an answer only after its call exits, and give a retry its own output path.

### 3. Negotiation rounds

For each round, write one prompt file per seat, `$RUN/r2-<seat>.md`, holding:

- the brief
- every seat's latest position, labelled Advisor A, B, C. Keep the lettering fixed across rounds and do not say which model is behind any letter. Do tell each seat its own letter ("Your last position is Advisor B"): seats keep no memory between rounds, and a seat that cannot find its own position argues against it.
- this instruction:

> These are the current positions of the council, yours among them. Say where another advisor has changed your mind and why. Say what you still hold and what evidence would move you. Then give your revised position in full, as CHANGE / OPTIONAL / NEW lists against your last one. Agree only where you are persuaded: a real objection is worth more than a quick yes. End with two lines:
> `POSITION: <your recommendation in one sentence>`
> `BLOCKING: none` or `BLOCKING: <what you cannot accept in the other positions>`
> Name something as BLOCKING only if another advisor's position above actually contains it. Do not list things nobody is proposing.

From round 3, add "Check each BLOCKING item against the text printed under that letter above, not earlier positions." before that instruction. In the last allowed round, open that line with "This is the final round."

Send them in parallel as in round 1 and save the answers as `r2-<seat>.out.md`.

Stop when every seat says `BLOCKING: none` and the `POSITION` lines describe the same recommendation. Otherwise run another round with the new positions. Stop after 3 negotiation rounds, or the `--rounds` value, whichever Tom set.

Pass positions on word for word. Do not summarise, soften or rank them between rounds: the seats negotiate with each other, not with your reading of them.

Between rounds:

- **A split on something measurable is a prompt to measure, not to negotiate.** Run the read-only experiment and pass the result as labelled evidence. Treat its passes with the same suspicion as its failures: an exit 0 can be a false pass, so read the script, not only its result.
- **An owner constraint that arrives mid-council** goes in as a labelled constraint, not as a vote.
- **When the question is about live PRs or issues**, re-read their state (`gh pr view --json state,isDraft`) before each round. The owner can merge or close one mid-council, and seats then argue a question that no longer applies.
- **A seat that blocks alone round after round is not noise.** Fix its points (or answer them with evidence) and re-ask rather than reporting 3 to 1.
- **Before reporting dissent**, check each BLOCKING line against the other seats' positions in that same round. Seats keep blocking proposals their authors already withdrew, and pin proposals on the wrong letter: match each block to a proposal by its content, not its letter, and report only what still stands.

**When the chair revises a document between rounds** (iterating a spec to `ready`):

- Freeze the document while a round runs. An edit mid-round reaches some seats half way through their read.
- When you rewrite a whole section to answer blockers, list the rules the old section held and check each one survives. A dropped rule comes back as a new block and costs a round.
- Apply a seat's optional notes only between rounds, and only when another seat blocks on the same point. Optional wording added on the chair's judgement introduces bugs.
- From round 3, state the bar in the prompt: what this document must decide, and what a later plan or a stop-the-plan check can settle.
- Once most seats are ready, send a diff since the last revision and ask only whether anything still blocks. Do this with at least one negotiation round still left, so blocks raised on the revised text can be settled.

### 4. Report

Lead with the result, then show how it was reached:

```markdown
**Consensus:** <the recommendation> (or **No consensus after N rounds**)

**Why:** <the reasoning the seats converged on, 2-4 bullets>

**What moved:** <who changed position, and the argument that did it>

**Dissent:** <any BLOCKING item still standing, with the seat's reason> (or "none")

Seats: claude, gemini, grok. Rounds: N. Transcripts: <$RUN>
```

Name the models in the report. Anonymity was for the seats, not for Tom.

When the rounds run out without agreement, report the majority position and the dissent side by side. Never write a consensus the seats did not reach.

## Unattended runs

A skill running with no person in the session (a factory build, a headless `review-loop`, a scheduled run) calls the council when it reaches a decision its own rules give to the person. The council then decides in Tom's place, inside these limits.

**Before convening.** Check whether the spec, the issue or the code already answers the question. A council costs six or more model calls, so it is for a real choice between options, not for a fact you can look up.

**What the council may decide.** A choice where every option can be undone with a commit: which fix to apply, which reading of a spec conflict to build, which side of a trade-off to take, whether a reviewer's finding is right and needs a fix.

**What stays with Tom.** Settling or waiving a review finding, merging, deploying, deleting data, spending money, and anything the calling skill names as only the person's. For these, still run the council, then hand over with its recommendation attached. Do not act on it.

**Changes to the workflow:**

- Put the options in the brief, lettered, and ask each seat to pick one and say why. Include "none of these" only when a seat may propose another.
- Ask nobody. Where the workflow says to ask or tell Tom, do this instead: a vague question means hand over; fewer than two seats means follow the calling skill's own hand-over rule.
- No consensus when the rounds run out: take the option that is easiest to undo, and say that is why it was taken. If no option is clearly easier to undo, hand over.
- Record the decision where Tom will read it first: the pull request or issue comment when there is one, otherwise the run's report. Use the report format above, with the question and the options on top. Write it before acting on the decision.

## Failure modes

| Symptom | Do |
|---------|----|
| A seat edits a file or runs a changing command | Stop the council, tell Tom what changed, do not revert it yourself |
| A seat's answer has no `POSITION` / `BLOCKING` lines | Ask that seat once more with the instruction repeated; if still missing, treat it as blocking and quote its last paragraph |
| All seats agree in round 1 | Still run one negotiation round. Agreement before anyone has seen an objection is weak. |
| Seats agree on wording but mean different things | Treat as not converged and run another round naming the difference |
