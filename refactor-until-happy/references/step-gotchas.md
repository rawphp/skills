# Step gotchas

Tested traps from earlier runs. `SKILL.md` points here at the confirm stop
(step 1e), before each step's edits (3b) and during live-test (3c).

## Confirm stop

- A confirm option that moves a clock rule (a zone, a day boundary) states its
  effect on every face that reads it: dates near midnight, times of day, and
  inputs that write instants.
- Before locking "check X under the row lock", grep the competing writers for
  which rows they lock. If none locks the row you would check under, the move
  serialises nothing; drop it.
- Before locking "remove accepted cycle pair A/B", delete the pair from the
  allowlist and run the guard on the unchanged tree. A hidden longer cycle
  shows now; plan its cut, and order the steps so each commit is green alone
  (cut the hidden edge first, remove the pair last).
- When closing a dual path needs an import onto a cycle, check first whether
  the caller lives in the wrong feature by the backend's domain order. Moving
  it may make the direct import legal with no new port.

## Implement

- Before the first edit, check that a test would go red if the code this step
  moves changed behaviour: break one branch of it, run the focused tests,
  restore. If nothing goes red, write characterisation tests first, on the
  unchanged tree. Assert what the code returns today, quirks and wrong-looking
  answers included, and list those under remaining instead of fixing them.
  Commit the tests alone (`test: pin <unit> behaviour`) before the step's
  edits, so they are green on the old code by construction.
- A behavior lock added in this step (exact-body pins for a "wire unchanged"
  step) proves nothing until it passes on the previous commit. Run it there:
  `git worktree add --detach /tmp/x <prev-sha>`, install dependencies, copy in
  only the test files, run, remove the worktree. Green on both sides is the
  proof; green only after is a snapshot.
- When the repo can host an import/boundary/guard test, **add or extend it in
  this step** so the success check stays fail-closed (`architecture-lenses.md`).
- When the step removes or renames a public symbol, grep the whole backend root
  (routes, config, database, tests), not only the scope paths.
- When moved code trips the static analyser's baseline, fix the types at the
  source (e.g. a generic `@return` on the relation the code walks) and prune
  the entries that no longer match. Do not baseline the new file. Prune only
  from a full-project run: a run over a few paths reports entries as unmatched
  that other files raise.
- Moving code between files orphans everything keyed on the old path: analyser
  baseline entries (which re-raise in the new file) and per-file census tests.
  Before committing a move, grep the baseline and `tests/` for the moved-from
  path and move each entry with the code, with a reason.
- Before choosing the folder moved code lands in, list the guards that scan
  that folder. A move can turn a pre-existing gap red there, and fixing it
  changes behaviour: pick an owner outside that scope and list the gap, or
  plan the fix at the confirm stop.
- A port from a lower module to a higher one's rule (a prop, an interface)
  takes the raw input, not the higher module's intermediate value. Before the
  first review, ask which member exists only to feed another, and drop it.
- Breaking a feature cycle by handing a component in as a prop: when the import
  guard scans test files, move the view's test to the composing layer (the
  page) instead of a fake that drops the cross-feature behaviour.
- The step's work is uncommitted while its guard is mutation-tested and
  formatted. Back the file up (`cp f /tmp/f.bak`) before each mutation and
  restore from the copy, never with `git checkout`. Never probe while a full
  suite runs in the same checkout: the suite reads the probed file, and its red
  looks real. Probe before or after, rerun any guard test that went red during a
  probe, and build an earlier step's guard version in a detached worktree. Guard each probe with
  `[ -f "$f" ] || { echo MISSING; return; }`: appending to a missing path
  creates it, and the probe passes against a stray file. In zsh, `$VAR`
  holding a command does not word-split, so a probe loop over it runs nothing
  and looks clean: put the guard command in a shell function and check the
  first line of output before trusting the loop. Give probe helpers prefixed
  names (`dlguard`, not `g`): a name that is already a zsh alias fails to
  define and the whole block dies on a parse error. Store `rc=$?` on the line
  right after the test command; `echo "… $(basename $f) exit=$?"` runs the
  substitution first and always reads 0. Run the formatter only on the
  step's dirty files. After each probe batch run `git status --short` from the
  repo root and check it against the step's paths before review: a scripted
  replacement holding `$` or `>` can write junk files above the package
  directory.
- A scripted import inserter anchors after the last complete `import … from "…"`
  statement, not on `^import` (which lands inside a multi-line import's braces),
  and skips a name the file already binds.

## Live-test

1. If the step adds a handler listed in a generated catalog or handwritten
   contract matrix, regenerate those artifacts in the same step and live-test
   them with the new unit file. Do not scope live-test to only the new unit.
   When the step edits a hand list (config profile, registry, matrix), grep
   `tests/` for copies of that list and run the full suite: a test that
   hand-copies the list breaks outside a focused run. The same goes for a step
   that makes a shared module read a new import at load: grep tests for
   whole-module mocks of that import (no `importOriginal`) and run the full
   unit suite.
   When the step moves throws or validation rules off the route or controller
   (a refusal helper, a `never` method, rule lists on another class), run the
   API doc export (Scramble, OpenAPI) in that step: generators infer error codes
   and request bodies from inline code and drop them silently.
2. Boot the app (any framework CLI or test run) after removing or renaming a
   symbol: boot-time files outside the scope still reference it when focused
   tests are green.
3. After any step that adds an import across modules, recompute the
   module-level import graph (simulate a planned move before making it).
   Routing a second writer through a shared authority can close a cycle. When
   a criterion is about dependency direction, guard acyclicity across the
   whole graph, not only the direct 2-cycle.
4. When closing a dual-path HTTP flow, live-test the validation error contract
   (field-keyed JSON), not only the success path. If the new authority swallows
   the exception type into a generic message, remap in the thin adapter so the
   field contract does not change.
