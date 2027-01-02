# Ship base and PR

Read at step 5 of `SKILL.md`, before push or `gh pr create`.

**Ship base** (do this before push/`gh pr create`):

- Confirm the chosen base exists under `remotes/origin/` (`git branch -a`).
- Check `git reflog` for merges or pulls this run did not make: another session
  can pull into a shared checkout mid-round. Rebase onto `origin/<base>` and
  confirm the tree is unchanged.
- Resolve a rebase conflict in a generated file (analyser baseline, schema
  export) by taking upstream's file and regenerating this branch's change, not
  by merging hunks by hand. Reinstall dependencies before the final checks.
- If work landed on a long **integration branch** and a PR from that head would
  dump the whole stack: keep those commits on the integration branch, then
  cherry-pick the step SHAs onto `refactor/<slug>` from `origin/<base>`. If the
  tree is dirty, stop and say what is dirty; never stash it.
- User says **stay on this branch**: commit steps there; do **not** auto-open a
  PR or push, and mark push as withheld in the progress file. At ship time, surface the trade-off (a PR from this head dumps the
  stack) and the options: (a) leave commits / push when they choose, or (b)
  cherry-pick step SHAs onto `refactor/<slug>` off `origin/<integration>`. Get
  their call before any push.
- If the integration branch is **local-only** and `main` is behind: pushing it
  establishes remote history. Unattended: do not push it; cherry-pick the steps
  onto `refactor/<slug>` from a base that exists on origin. With the user present:
  ask first, then `git push -u origin <integration>`
  and PR `--base <integration>`. If they decline, leave the feature branch
  pushed only if they allowed that, and hand them the exact `gh pr create`
  command; finish the progress log either way.

If this branch already has an open PR (`gh pr list --head <branch>`), push, then
rewrite its whole body from the template below with `gh pr edit <n> --body-file
<file>`, so Behavior changes, Criteria, Steps, Remaining and Risk cover every
commit on the branch. Run `gh pr create` only when there is none.

```bash
git push -u origin HEAD
gh pr create --title "refactor: <design goal in ~6 words>" --body "$(cat <<'EOF'
## Summary
- Architecture refactor toward: <happiness criteria, short>
- Dimensions addressed: <domains, contracts, integrations, …>
- Project: `<project>`
- Progress log: `/tmp/refactor-<project>.md` (session artifact; key points below)

## Why this work
<the problem, its evidence, and the runners-up left for later>

## Architecture gaps closed
- …

## Behavior changes
None. <or, for each bug fixed:>
| Before | After | Reason, and evidence it was a bug | Commit |
|--------|-------|-----------------------------------|--------|

## Criteria
- [x] / [ ] ...

## Steps landed
| Step | Dimension | Commit | Live-test | Review |
|------|-----------|--------|-----------|--------|
| ... | contract | `sha` | pass | clean/fixed |

## Deferred / remaining
- ...
<never a suspected security gap: that goes in the step 6 report>
<for a data move: this stage, the shape reads trust, the next stage and the proof it needs (`refactor-kinds.md` § Data model)>

## Testing
- Live-test: `<commands>` (pass)
- Autoreview: always-on + selected lenses (fan-out workers|in-session) after each step
- Stop re-score: `<verify commands + pass/fail>`

## Risk: n/5
<0 = no runtime effect, 5 = cannot be taken back; one line why. Any bug fix adds at least 1: never below 2/5, at least 3/5 for permissions, money, stored data or a public API. A migration adds at least 1 too: at least 3/5 when it writes or moves stored data. Name the fix or migration here>

## How to revert
`git revert <sha range>` (or the squash commit once merged), then any step a revert does not undo.

## Notes
- Do not merge without human skim of criteria checklist
EOF
)"
```

Then update the progress file: `Branch` is the branch the PR was opened from, and
`Shipped in` holds the PR number for every step in it. After any rebase or
cherry-pick, replace the logged SHAs with the new ones, and mark a `refactor*`
branch the steps were moved off as superseded.

If `gh`/push fails: try again a few times over some minutes. Still failing: leave
commits on the branch, print exact push/PR commands, and still finish the
progress file. Report the run as blocked, not done. Only a run that resumes from
this progress file may push the branch and open its PR. Other runs that can see
the branch skip its problem until a person acts (`resume.md`). A branch that was
never pushed is visible only in this clone: say so, because a run on another
machine will do the work again.
