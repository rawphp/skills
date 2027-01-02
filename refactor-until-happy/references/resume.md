# Resume a run

Read when `/tmp/refactor-{project}.md` already exists.

If `/tmp/refactor-{project}.md` exists:

1. Read it fully.
2. Verify branch and `git log` match the logged SHAs.
3. Verify the log includes an **architecture map** and criteria tied to dimensions 1–8.
   If it is peel-only, re-baseline (step 1) before continuing.
4. Look up the PR opened from the logged branch. Its state decides what this run
   is. The topmost row that matches wins:

   | State | This run |
   |-------|----------|
   | Push withheld, whatever the PR's state | The hold lasts until the user lifts it. Unattended: no commit, push or PR on that branch; new round on other work. With the user: add local commits if they ask |
   | PR closed without merging, or merged and since reverted | Somebody turned it down. Do not continue the branch. New round on other work |
   | A step is done with `Shipped in` empty, and its change is in neither the open PR nor `origin/<default-branch>` | That work comes first. If the branch's PR merged, cherry-pick the unshipped steps onto a new branch off `origin/<default-branch>`, and log the branch and the new SHAs. Finish or stop the remaining steps as `SKILL.md` § 4 says, run 4b, then push to the open PR or open one (`ship.md`) |
   | PR merged | New round on a new branch. Steps left over are candidates, not a backlog to continue |
   | All criteria met, or every step left waits on a person's decision or already failed in an earlier run | New round on other work. Carry the waiting steps under remaining |
   | Anything else | Continue from **Next step** on the same branch |

5. A **new round** (N+1) runs `SKILL.md` from step 0, with the same gate
   sequence: re-map intended-vs-implemented against current AGENTS/docs debt and
   draft a **new** criteria set for work step 0's table leaves open. If nothing
   clears the bar in `refactor-kinds.md`, stop with no PR.

   Step 1d moves the old progress file aside, and step 0 of every later run reads
   it there. To go back to that branch, such as when the user lifts a hold, move
   the live file aside and that one back, then apply item 4.
6. On re-baseline, rank what remains by the evidence in `refactor-kinds.md`, not by
   the kind the last round worked on.
   Slimming a test pyramid is a criterion only when domain law still exists *only*
   behind a surface test layer; otherwise defer it.
7. Before editing round N+1, run existing architecture-guard tests (or the
   project's equivalent), fanned out if independent. Reds on this round's
   surfaces get fixed in the step that owns that surface (path-scoped). Reds
   outside the round stay deferred in the log — do not expand scope to green
   the whole guard folder. Also list each existing guard's scanned set and
   compare it with the real members of the class it names. Where they differ,
   derive the set from the owning layer and keep the old pattern as a floor.
   When a pinned cycle-pairs allowlist exists, mine it before planning: pins
   whose source is the shared module itself, the strongly connected groups of
   the pins, and for each pinned class which domains use it. A class only the
   other side uses moves in one file.
8. When item 4 says to continue, use the same gate sequence, including lens autoreview and stop re-score.
9. Do not re-litigate completed steps unless live-test or re-score now fails.
