# Completion commit

Read before the completion commit at the end of every run that produced fixes.

Run this **after** the final phase re-gate (or after stop/blocked), and **before** the final report. Applies whenever this run produced uncommitted changes from fixes — READY or NOT READY.

## When to commit

| Situation | Action |
|-----------|--------|
| Working tree has uncommitted changes from this loop's fixes (simple inline, docs mitigations, leftover after a factory build) | **Commit them** |
| Clean tree (Approve with no fixes, or a factory build already committed everything) | Skip; report `Commit: none (clean tree)` |
| Only unrelated WIP remains (paths this loop never touched) | **Do not** stage/commit foreign WIP; report it under Files touched / notes |
| Mixed: loop fixes + unrelated WIP | Stage **only** paths this loop changed; commit those; leave foreign WIP alone |

Do **not** wait for the user to commit ship-loop fixes. Do **not** push unless the user asked.

## How to commit

1. Re-assert review branch name. Inspect: `git status`, `git diff` / `git diff --staged --name-only`, recent `git log` style on this branch.
2. Unstage foreign paths (`git restore --staged <path>`) if anything this loop did not touch is already in the index. Leave foreign WIP unstaged — do not force-add product renames from other sessions.
3. Stage only files this loop (or a factory build on this branch) modified for gate findings.
4. Commit with a message that states ship readiness and what was fixed. Use a HEREDOC:

```bash
git commit -m "$(cat <<'EOF'
branch-ship-loop: <READY|NOT READY> — <short summary of fixes>

<maintainability-review and/or release-safe fixes; list key paths or findings>
EOF
)"
```

5. Confirm: `git status` clean for staged work (or only unrelated WIP left).
6. Put the resulting commit SHA (short) in the final report.

## Rules

- **One completion commit** for all remaining uncommitted simple/loop fixes from this run (a factory build may already have made commits earlier — do not squash those). Early hot-tip commits of simple fixes still count; do not squash them into a later completion commit.
- If a bad completion commit already included foreign paths and is unpushed: soft-reset → restage only loop files → recommit.
- No co-author trailers; use the repo's normal git author config.
- Do not amend prior commits unless the user explicitly asked and the amend is safe (HEAD unpushed, created by this run).
- If commit fails (hooks, empty stage after filtering WIP), report the failure; still emit the final report with readiness.
