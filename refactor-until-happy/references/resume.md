# Resume a run

Read when `/tmp/refactor-{project}.md` already exists.

If `/tmp/refactor-{project}.md` exists:

1. Read it fully.
2. Verify branch and `git log` match the logged SHAs.
3. Verify the log includes an **architecture map** and criteria tied to dimensions 1–8.
   If it is peel-only, re-baseline (step 1) before continuing.
4. If the branch has step commits and no PR was ever opened from it, that work
   comes first. Finish or stop its remaining steps as `SKILL.md` § 4 says, run
   4b, then push and open the PR (`ship.md`). Do not start a new round on top.
5. If the log shows **all criteria checked off**, its PR is open or merged, and
   the user re-invokes: this is **round N+1**. Re-map intended-vs-implemented
   against current AGENTS/docs debt, draft a **new** criteria set for work
   `SKILL.md` step 0's table leaves open, then continue the same gate sequence.
   If nothing clears the bar in `refactor-kinds.md`, stop with no PR.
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
8. Continue from **Next step** with the same gate sequence (unless round N+1
   re-baselined a new backlog), including lens autoreview and stop re-score.
9. Do not re-litigate completed steps unless live-test or re-score now fails.
