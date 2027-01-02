# Send-backs and relaunches

Load when the factory sends a message after `FACTORY-DONE`, or when the run starts on a branch that already has commits. `SKILL.md` § Gate says which last line each message gets. This file says what to check before changing anything.

When Read picked a login other than the active one, or picked its account by a push dry run, every `gh` and `git` command here runs as `SKILL.md` § GitHub account says.

## First, is there anything to do

Compare `HEAD` with `git ls-remote origin refs/heads/<branch>`, run `gh pr checks <n>`, and read the newest review-gate comment (its state is the base64 block). Then:

| What you find | Do |
|---|---|
| The message is only review-gate's summary: 5/5, nothing open, its `head` is the branch tip, no check failing | No commit, no push. `FACTORY-DONE`. Name an org-level fix the message asks for (a variable, a secret) as owed by an org admin. `mergeStateStatus` can read `UNSTABLE` only because review-gate's own check is pending: judge by the checks that are not passing |
| Relaunched, and every finding of the newest review maps to a pushed commit, no check is failing, and the PR body lists the last commit | No commit. `FACTORY-DONE`. The factory re-reviews the head |
| Relaunched after nobody ruled on a disputed finding, with no send-back message | There is nothing to dispute yet. Search the base and the issues for a fix to the subject, check the literal criteria still hold on a merge with the base, then `FACTORY-DONE` with no commit, so the review and ruling run again |
| The fixes are pushed but the PR body lists older commits | Refresh the body (below) |

## A failed check

Read the failed job's log first: `gh api --allow-escape-sequences repos/<owner/repo>/actions/jobs/<id>/logs` works while a re-run is in progress, when `gh run view --log-failed` does not.

- **A later attempt is running or passed** (`gh run view <id> --json attempt`; job ids change per attempt). When it passes, and the diff since the last head that passed is tests or comments only, make no commit. Note the flake and its evidence in the PR body.
- **The failure is in code the PR never touched.** Prove it with `git diff --name-only origin/<base>...HEAD` and a local stress run of that one test, under CPU load too. Look for random fixture values in the fields the assertion reads, and force a colliding value to reproduce it. Then stop `stuck` with the evidence. Do not edit files outside the issue to make a flake pass.
- **That flake is already proven and the base has moved.** Merge the base, re-run the affected suite on the merged tip, push. The new head gets fresh checks without a job re-run, which is outside this run's writes.
- **"Cancelled".** Compare the step times with the job's `timeout-minutes` and with the same job on the base, and search the open issues for the limit, before reading any code. When every test passed and the branch adds no time, change no file: push an empty commit that says why.
- **The issue says the check stays red until a person acts** (applies a label). Confirm it fails only on the rows the issue expects and that the label is absent. Change nothing, never the baseline or the check, and stop `stuck` naming the label and the PR.

## A review finding

- **Before fixing,** re-read the acceptance criteria for the function you will touch. A criterion that pins its exact body ("calls X and nothing else") fails if the fix lands inside it: put the step in a sibling.
- **A criterion and a finding conflict.** Re-read the criterion's exact trigger and look for a change that takes the disputed case out of that trigger with the output unchanged, instead of picking one side again.
- **A conditional fix** ("if 0.7.3 is tagged, ..."). Check the condition against origin (`git ls-remote --tags origin`) before any edit. When it is false, cite the evidence and still make the smallest edit that removes what misled the reviewer: a "no change" that is only in the reply comes back at a higher severity.
- **A finding disputed on an earlier attempt.** Before disputing it again, search the issues, the pull requests and the base's log since the branch point for its subject. When a person has merged a fix, merge the base, link the fix in the PR body and re-run the checks.
- **The same inference reopens with a new edge case each round.** Stop refining the rule. Take the reviewer's suggested removal and name its cost on the receipt.
- **The fix reverses a behaviour.** Grep every test file for the old expectation before pushing, not only the tests beside the changed module.

## A merge conflict

Fetch the PR branch as well as the base before merging: another session may have pushed a partial merge. If the push is still rejected, merge the remote tip into yours, never force-push. When both sides resolved the same lines, `git diff HEAD~1` shows whether the final tree is the one you tested.

## Every push that answers a message

In the same step, refresh the PR body with `gh pr edit <n> --body-file .factory/receipt.md`, so a timeout never leaves a stale receipt. `.factory/` may be gone by now: recreate it as `SKILL.md` § Scratch says, at `git rev-parse --show-toplevel`.
