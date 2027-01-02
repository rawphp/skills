# Check

Load at step 5. This is a loop, not a report.

```text
tests green
  → review cycle (gate call → panel → collect → decide)
      → score 5 → mutation pass → live → Gate
      → findings → Make → tests → commit → review cycle
until: score 5 | cycle == 50 | two cycles without progress
```

## 1. Tests

Run the contract `test:` command from the worktree. Red → Make (counts toward Make's 3-strike, not the review cycle). One unexplained failure in many runs is red too: find the cause (a parallel test, an inherited handle, a timing bound) and prove the fix with 30 or more consecutive green runs at the tip.

**Long commands.** A foreground call is cut, or moved to the background with everything chained after it, at about 10 minutes. Give each long suite its own call with an explicit timeout, sized to end in under 8 minutes. When a script that chains many steps is cut, run its remaining steps one by one.

**Read the output, not only the exit code.** A tool that runs out of memory can print a stack trace while its wrapper exits 0: give it more heap and run it again. A wrapper that exits non-zero while every test passed is re-run through the runner's own binary, and the receipt quotes the command whose exit code it reports.

**A package-scoped run** builds only that package. When a test starts a sibling binary of the workspace, build that first, or the missing file looks like a test bug.

**Before the first push,** run the repo's structure tests whole (module graph, comment rules, config scans), without fail-fast. A filter by changed module never selects them, and a fail-fast CI shows one broken rule at a time.

**S mechanical:** green (or no tests needed, say why) → Gate. No panel.

## 2. Review (M/L)

When the launch message has the gate-session line (`SKILL.md` § Gate), skip the panel: tests green → mutation pass (`references/review.md` § 6) → § 5 Live → Ship. The factory's review-gate reviews the pull request.

Load `references/review.md` and run one cycle on the tip. Checker model: `references/models.md`.

## 3. Feed into Make

The cycle's open blockers and actions, with their ids, are the next Make contract. Blockers cannot be skipped. Re-run tests. Re-run every acceptance criterion that is a literal command too (a `git grep` that must print nothing): a fix can break one an earlier commit met.

When that Make is green, commit the cycle (`references/commits.md`, `fix:`) **before** the next cycle. Reviewers re-check the tip that includes the fixes; a finding is fixed when its reviewer says so, not when the maker does.

## 4. Cycle

Before each cycle, `git fetch origin`; when `origin/<base>` moved (another PR landed), `git merge origin/<base>`, re-run tests and commit, so reviewers and the gate see the merged tree rather than a conflict on the files every change touches. The fetch runs as `SKILL.md` § GitHub account says when Read picked a login other than the active one, or picked its account by a push dry run.

Cycle starts at 1 after the first review. Score 5 → the mutation pass (`references/review.md` § 6), then § 5 Live, then Gate. Else review again.

**Max 50**, or two consecutive cycles without progress (`references/review.md` § 5): stop `stuck` and list the leftovers. Do not open a "good enough" PR as if it were clean.

## 5. Live

An acceptance criterion with no test (docs, visual): verify it yourself and note `screenshot <path>` or `verified <file:line>` on the receipt.

A UI or API criterion: run it once through its real entry point with data shaped like the contract's own examples, from a detached worktree at the tip. Whatever breaks becomes a failing test first, then Make.

Before planning a browser drive, check the browser starts at all (one line that launches it and exits). When system libraries are missing, call the routes the page uses with `curl` and name the browser drive as owed in the PR. Before asserting where an item moves, read the code that places it and pick data where the move must show.

A reviewer's note that nothing in the repo shows what an outside system returns for a repeated call is a live check, not a nit: makers and reviewers only have fakes. Call it twice against the real system before the fix cycle closes and give the maker the exact responses.

Receipt fields: `references/receipt.md` § Review.
