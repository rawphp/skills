# Architecture lenses (proofs, not CE personas)

Read this during **Baseline** (with `architecture-dimensions.md`), before each
**autoreview**, and before the **stop-time re-score**.

These are architecture proofs that a happiness criterion is still true.
They are **not** persona-review rosters. Do not spawn that roster per step.
Do not treat file size or "yesterday's HTTP client broke" as the definition of
happy. Compose: optional `/architecture-analyst` before the map; optional
`review-gate` once on the PR after the loop.

---

## Always-on (every significant step)

Run on **this step's diff and named paths only**:

| Check | Fail when |
|-------|-----------|
| Success check still true | The step's verify command or lens proof is red |
| No new dual-path / contract bypass | A second writer, leaked internal, or skipped choke point appeared |
| Not peel-only | The diff does not move a named criterion / map dimension |
| Behavior preserved | Anything a user, API caller or reader of stored data can notice changed, even if declared or better. Only a bug fix that meets `SKILL.md` § Bugs found on the way passes |

Must-fix → fix → re-run focused live-test → re-review only the fix.
Nits → log as deferred unless they violate a criterion.

---

## Dimension → lens

Select lenses from the step's **Dimension** field (and any other criterion the
step claims to move). Cap **4 judgment workers** per gate (always-on + up to 3
lenses). Batch extras. Never select a lens whose domain is absent from the step.

| Dim | Lens | Proof (instantiate from the map — do not invent modules) |
|-----|------|----------------------------------------------------------|
| 4 | **contract** | Public façade / routes / exported types are the contract. Internals have zero outside imports. Allowed dependency arrows still hold. Additive vs breaking is explicit. |
| 2 | **domain** | Owns / must-not-own still true in the import graph. |
| 3 | **flow** | One write authority. Failure and retry still go through the choke point. Hot path: same rows, order and totals as before, from fewer queries or less work, pinned by a count the test asserts. |
| 5 | **integration** | Vendor / protocol types live only in the owner package. |
| 6 | **runtime** | HTTP, CLI, jobs, webhooks and MCP/tools that hit the same law before the step still do. Deleted code: no entrypoint, schedule, config or stored value could reach it. |
| 7 | **data** | Single writer per business fact. No new store writes from the wrong layer. A schema change is one stage of § Data model in `refactor-kinds.md`. |
| 8 | **governance** | No surface this step touched lost or gained an authz, validation or idempotency check. |
| 9 | **structure** | Complexity **deleted**, not moved. No new god module. Coupling down. File size is never the criterion. A structure-lens reviewer is forbidden from filing "split this file" unless that split is the named success check. |
| 10 | **guard** | A fail-closed architecture test (or equivalent import/boundary guard) would fail if this gap reopened. |

Dimension 1 (product) has no extra lens — always-on + the criterion text.

A surface that already skipped a check before the step is not a must-fix: adding
the check is a new refusal. List it under remaining, unless it meets `SKILL.md`
§ Bugs found on the way. A missing authz or validation check goes in the step 6
report, not in the PR body, which may be public.

A **contract** step must not accept peel findings as the review. A **structure**
step must show concepts removed, not files created.

---

## Bind each criterion

Every happiness criterion names:

- **Dimension** (1–8 primary; 9 only as a tactic under a 1–8 outcome)
- **Lens** from the table above
- **Verify command** — a grep, import-graph check, or architecture-guard test
  the next session can re-run without judgment

A criterion with no verify command is **not met**. Do not tick it from memory.

### Architecture-test default

When the repo has a test runner that can host an import / boundary / guard test
(Pest `arch()`, PHPUnit, Jest, a restricted-imports lint, etc.), the verify
command **is** that test: add or extend it in the same step so the gap stays
fail-closed.

Skip the test only when the harness cannot prove it honestly (see SKILL.md 3c
composition rule). Then the verify command is the grep/composition, and the log
marks the test **deferred**.

If prior refactor PRs are still unmerged, put this round's guard in a **new**
file (SKILL.md 3b).

A guard written from the one offending line catches only that spelling. Before
review, make each guard hold:

- **Self-test.** A fixture list of the removed shape plus its other spellings
  (positive form, other quote style, aliases, grouped imports, dynamic imports)
  and one legitimate read that must pass. Assert the scanned set is non-empty
  and that any exempt file exists. Give fixtures a path no exemption or owner
  covers: a fixture at an exempt path reports 0 errors while the real tree
  still fires. Name these shapes in the guard worker's
  brief too, because first reviews keep finding them: the inverse side of a
  relation (`$parent->children()->attach`), a constructor call with no
  arguments, a later call in the same statement exempting an earlier one
  (ternary or match arms), a string copy of an enum's values, a file
  reached only through other files, and the owner's own `self::`/`static::`
  form after the formatter rewrites `Model::`. Put the line the step removed
  in the fixtures verbatim, and match to the end of the statement (`[^;]*?`),
  not to the first bracket: a payload with an array index cuts `[^\]]*` short.
- **Exemptions.** Exempt the one file that owns the value (plus a defaults or
  debug-fixture file if needed), never a folder or a token on the line. A
  line-content exemption such as the owner's argument label passes every call
  site, and a folder exemption hides a second owner inside it. When other
  files only send or document the name, point them at an owner constant
  instead of exempting them, and match every spelling the framework
  normalises to the same name (case, `_`/`-`, a server-key prefix). Add the
  call-site shape to the self-test fixtures. Reviewers attack the exemption
  first: before spawning the guard worker, grep each exemption's literal across
  the app and list the hits in its brief.
- **Rule copies.** A regex for a rule's literal values misses a copy written
  with the owner's constants under other names or across line breaks. Also pin
  every reference to the rule's rarest constant to the owner file (plus any
  known inverse). Before spawning the guard worker, grep for the rule's
  *outcome* (a "$" glued to a number, a date passed to a date-taking API, a
  column read by foreign key), not its canonical spelling: hand-glued, by-id
  and bare-`now()` copies turn up every round. Pin counts per file for sources
  no regex can see.
- **Computed values with hand-rolled copies** (a "today" off the browser
  clock, a year template) cannot be pinned in every spelling. Pin the
  declarative surface (exports that rename the owner), list the semantic
  copies on the PR as a product question, and do not claim every read is
  pinned.
- **"This class writes nothing itself"** with an exempt receiver fails through
  the receiver's relations, a rebinding loop or closure, or a second
  transaction. Strip the known legitimate writes by exact text, ban every
  write verb on any receiver in what is left, ban helper methods outright (pin
  the method set), and pin how each exempt variable is bound. Exempt a line by
  path plus exact text, never by a lookbehind token.
- **Probe placement.** Put a mutation probe at the end of each scanned file,
  not only near the top. A scanner that cuts at a test marker or counts braces
  can skip later production code or fail open on string fixtures.
- **Cycle allowlists.** Do not delete allowlisted edges before the cycle
  search, because that hides longer cycles through them. Allow an edge on a
  cycle only when both of its ends are in the allowed group. After removing a
  pair A/B by cutting B -> A, also assert the cut edge is absent and the kept
  edge A -> B is seen: the cycle check alone holds only while A imports B.
- **Scanned set.** Derive the targets from the owning layer (e.g. the modules
  it imports), not a file-name prefix or folder pattern, which misses an
  odd-named member of the class. Read test-only exemptions from the module
  tree's own declarations, not a hand list, and assert every source file is
  either scanned or exempt.
- **Reach rules.** Write "file X may not reach Y" as an allowlist from the
  start: pin the names X may import and call, resolve each through its import
  lines, and fail any other qualified name, class-shaped string, container key,
  bare helper call or variable-as-class. A denylist of readers or methods ends
  one hop short. When the guard pins which files may name a model, also pin
  every file that names one of those readers, or a new file writes through the
  reader's instances without naming the model.
- **Parse imports.** Read imports with the language's parser, never a regex
  (TypeScript: the compiler API with the script kind picked from the file
  extension), and fail the file on any parse diagnostic. Cover type-position
  imports, re-exports, `require` and mock calls. A regex comment stripper
  hides live imports. Build this scanner before the baseline map and take the
  map's import graph from it: a grep over raw source counts doc-comment links
  as imports. A frontend rule goes in the frontend's own lint (a script in
  `npm run lint` using the parser), not a backend architecture test, which
  path-filtered CI skips on frontend-only PRs. Group literals by their
  holder node (an array, one run of fall-through cases, a chain of one
  operator), not by a regex over brackets.
- **Pin behaviour, not a marker.** A count of a status word does not pin the
  rest of that return: assert its sibling fields too. Key a pending allowlist
  on what the bad code does (e.g. any response builder whose status is not a
  literal 2xx/3xx, read from tokens), not a marker it carries, so the only way
  off the list is the real fix. When an open PR renames the pinned call, pin
  the sum of both names and check that sum on the open PR's file before
  locking. After deriving a rule from the owner's existing one (two hand-written
  predicates become the owner's rule plus a list), mutation-probe the pin test
  again: its comparisons can turn always-true. Check a behaviour test (the
  capability's truth table) still goes red.
- **Ban the source, not the verbs.** For "one owner of X" (the clock, a row
  and its job), ban every mention of the source outside the owner: a
  no-argument `new Date`, `Date.now`, a date-library import; `new TheJob`,
  `TheJob::`, the table name. Pin the legitimate uses with exact counts. A list
  of read methods or dispatch verbs misses the next spelling (`Bus::chain`,
  `Queue::push`, raw SQL). When a verb list is unavoidable, build it from the
  installed framework's public methods (Eloquent's `Builder.php` and
  `Query/Builder.php`), not memory, and add the relation-property form
  (`$rule->type->update(`) beside every relation-method pattern. For a status,
  pin only the transitions the round fixes; a census of every enum is noise.
  For a one-writer rule on a name, ban any string piece holding the name's
  distinctive part and require the one allowed hit to be a call argument.
  In the same step, close writes that never name it (take the column out of
  mass-assignable fields).
- **Allowlists.** When the guard allowlists known writers, assert each listed
  file holds exactly its count (a missing file may count 0), since "at most N"
  leaves spare budget for a bypass. Give each entry a reason, and self-test the
  shapes where the payload is built away from the write call. Pin remaining
  copies by file and name, not by count alone: a count lets a copy be swapped
  for a new one inside a pinned file. Sort both sides
  of an exact path map before comparing, since directory order differs between
  macOS and Linux. When main moves under an open pin, re-run the guard on the
  merge. When a step closes an entry, grep the guard's self-test for it: it
  may be the self-test's stale fixture. Leave copies in files an open PR edits:
  pin them by exact count with the PR number as the reason, and convert them
  before shipping if that PR has merged.
- **"X renders the same as Y" rules.** The guard runs both real surfaces and
  asserts their outputs are equal, asserting too that the shared output holds
  the inputs that could drift. A test that re-composes the output is a third
  copy, not a guard. Mutation-test each surface separately.
- **DB-free.** A guard that needs the framework booted extends a base class
  without the database refresh; otherwise it migrates the shared test DB under
  any suite running beside it. Prove it by pointing the DB host at an
  unreachable address and running.

### Recipe templates (instantiate; do not paste blindly)

Pre-lock and re-score use the same commands. Fan them out as **mechanical
proofs** (parallel shell). Do not spawn agents to run `rg`.

**Tracker override (before locking a spec-rule criterion):**

```bash
rg -n "<status-or-behavior term>" .do-work docs AGENTS.md CLAUDE.md README.md
```

If the tracker pins the opposite, the criterion is void.

**Authority scope (before locking a criterion that routes a second surface
through an existing authority):** list every store the authority can write, and
grep the spec for rules that restrict that surface. When the spec bans part of
what the authority does, offer the criterion with the authority's scope
narrowed (a flag, a smaller method).

**Dual-path / flow (production call sites of the low-level API):**

```bash
rg -n "<LowLevelMutator>\(" --glob '!tests/**' --glob '!docs/**' --glob '!vendor/**'
```

Docs and helper unit tests do not prove sibling surfaces go through the authority.

**Fake pagination (SPA `per_page`):**

```bash
rg -n "->paginate\(|->get\(|per_page" <http-controller-or-equivalent>
```

A client `per_page` with `->get()` is a no-op. Drop the param or change the
criterion to "remove dead per_page".

**Contract / internals leak:**

```bash
rg -n "use <InternalNamespace>\\|from ['\"].*/internal" --glob '!<owner-package>/**'
```

A grep for the alias misses relative imports. For a "module X imports no Y"
criterion, write the path-resolving boundary script (aliases and relative
specifiers) before locking and run it as the pre-lock proof.

**Integration / vendor isolation:**

```bash
rg -n "<VendorType>|from '<vendor-pkg>'" --glob '!<owner-package>/**' --glob '!tests/**'
```

**Governance on every entrypoint:** list runtime surfaces from the map, then
record which mutating paths call the policy helper. Paths that already answer the
same can share it. A path that skips it goes in the step 6 report.

**Guard test:** run the project architecture-guard file or the test this step added.

When unifying dual-path sibling capabilities, first compare what each path
refuses and its side effects (events, analytics). Where they match, prefer
routing the sibling through the shared authority over allowlisting both writers.
Where they differ, keep the difference explicit at the call or list the pair
under remaining: routing must not add a refusal or an event.

---

## Fan-out / fan-in

Independent architecture proofs run in parallel. Dependent work stays sequential.

| Gate | Fan out | Sequential (do not fan) |
|------|---------|-------------------------|
| Baseline map (1a) | — | The map. Dim 10 needs 1–9. |
| Pre-lock proofs (1b) | 2+ independent verify commands (tracker, dual-path, pagination, vendor grep, …) | Drafting the criteria set |
| Autoreview (3d) | Always-on worker **and** each selected lens worker | Implement the step first |
| Live-test (3c) | Independent focused tests vs smoke only if neither needs the other's result | Usual: focused tests, then smoke |
| Stop re-score | One mechanical command per criterion; one judgment worker per criterion that has no command | Ticking boxes |

**Mechanical proofs** (grep, guard test, import check): parent runs them in
parallel via shell. Never spawn a worker to run `rg`. Parallel shell calls do
not share a working directory: give each command absolute paths or its own
`cd "$ABS" &&`.

**Judgment proofs** (always-on, selected lenses, "complexity deleted vs moved"):
parallel workers.

Do not proceed to the next gate until **every** launched check is collected
(fan-in). Incomplete set → do not synthesize a pass.

### Dispatch

`review.mode: in-session` → run lenses in-session, still parallelize mechanical
commands; note "in-session" in the log. Skip workers.

Otherwise:

1. Read `launch-subagent` before any worker spawn.
2. If `CMUX_WORKSPACE_ID` is set: read the `cmux` skill. Watchable workers go in
   **panes**, not hidden `spawn_subagent`. Each child prompt ends with
   `cmux wait-for -S TOKEN`. Parent arms the pane-complete monitor, waits,
   reads the report, **then closes** the child. No token / no collect / no close
   is an incomplete dispatch. Read each pane within ~20 s of launch. An idle
   composer or a dialog (usage limit, paid credits) means the worker never
   started: close the workspace, run the lenses in-session, log the fallback.
   Never accept a paid-credits prompt.
3. Else: `spawn_subagent` in **one** parallel batch. Collect every successful
   launch before synthesis. Do not detach into a polled background job.
4. Workers are **read-only**. They do not commit, push, or edit. Parent owns
   edits and the single commit after fan-in.
5. Prompt workers with the exact paths, the step intent, the criteria, the
   selected lens, and "do not search the rest of the repo." Name the single
   test file a worker may run, if any; start the full suite only after fan-in,
   because two test runs in one checkout share its database and fail on
   connection errors. Ask a guard
   worker what would make the rule simpler, and take a smaller model of the
   rule when one is offered.
6. Time-box (~2 min / first-pass tool budget). Hung or wandering worker → kill
   it, run that lens in-session on **this step's paths only**, log the fallback.
7. Before a large wave, respect usage-limit checks (`stay-within-limits`) when
   the session is already near a cap.

Default `review.fan_out: auto`. `review.max_workers: 4` judgment workers per gate.

### Worker return (compact)

No transcript. Parent fans in from this shape:

```text
lens: always-on | contract | domain | flow | integration | runtime | data | governance | structure | guard
verdict: pass | fail
must_fix:
- <title> — <file:line> — <one-line evidence>
nits:
- <title> — <file:line>
```

A worker that edited files or searched outside the named paths is invalid;
discard and re-run in-session on the paths.

### Fan-in

1. Union must-fix. Same defect + same fix path → one finding.
2. Workers disagree on whether a change is observable → read the value's
   consumer and record that trace in the step block. Do not settle by vote.
3. Any must-fix → do not commit. Parent fixes, re-runs focused live-test, then
   re-reviews **only the fix** (fan out again only if 2+ independent fix proofs).
4. Nits that do not violate criteria → deferred in the progress log.
5. Log worker count, lenses, and collect/fallback in the step block.

---

## Stop-time re-score

Before opening the PR (or stopping for max-steps / budget / blockers), **re-run**
every criterion's verify command. Do not tick boxes from the step log. The
behavior read in `SKILL.md` 4b comes first, because it can revert code.

1. Fan out mechanical commands (one per criterion).
2. Fan out a judgment worker only for a criterion whose verify command cannot
   run (deferred harness). Still require cited evidence.
3. Fan in. Write the re-score table into `/tmp/refactor-{project}.md`.
4. A red re-score is not "happy": either fix on this branch (new step) or stop
   with that criterion **unmet** and list it under remaining.
5. Optional after the loop, not inside it: `review-gate` on the PR for
   ship defects.
