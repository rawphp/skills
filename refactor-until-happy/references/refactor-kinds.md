# Kinds of refactor

Read in step 1a, after the map and before drafting criteria. It says where to
look, what counts as evidence, and how each kind keeps behaviour the same.

## Choose by evidence

Gather evidence across the kinds first: files that change most (`git log
--since=3.months --name-only`), areas where `fix:` commits cluster, features
whose commits touch many files, import cycles, slow or repeated queries. Then
rank the problems and take the strongest. Add the next one only when the first
leaves the run under the size in `SKILL.md` 1c. Do not work through the list,
and do not fill a PR with small wins that miss the bar.

A problem clears the bar when you can name what it costs now: changes that are
slow or risky, bugs it caused or hides, work it blocks. If nothing clears it,
stop with no PR (`SKILL.md` step 4).

| Kind | Dimension and lens | Evidence | Behaviour stays the same when |
|---|---|---|---|
| Delete dead code | 6 runtime | No caller, route, job, config or stored value reaches it | It is proven unreachable. A feature or compatibility path somebody can still use is not dead |
| Split by business area | 2 domain | One module changes for unrelated reasons | Public calls answer as before |
| Dependency direction | 4 contract | Import cycles, reaches into another module's internals | Only imports and ownership move |
| Simplify a critical flow | 3 flow | Many hops, hidden side effects, hard to follow end to end | Same side effects, same order, same refusals |
| Remove needless layers | 4 contract | Pass-through services, one-implementation interfaces, unused config | The caller gets the same answer and errors |
| Data model | 7 data | Overloaded columns, flags that contradict, one fact stored twice | See below |
| Growth points | 4 contract | Each new report, role or integration edits many files | Every existing case answers as before |
| Hot paths | 3 flow | N+1 queries, repeated reads, needless work | See below |
| Failure handling structure | 3 flow | The same retry or error code written many ways | Same limits, retries, statuses and messages. A new timeout or retry is a behaviour change |
| One owner per rule | 2 domain; 8 governance for permissions and validation | Copies that could drift into a bug: money, permissions, dates, state | The copies already answer the same for every input |

**Data model.** Every stored fact keeps its meaning and every reader gets the
same answer. Compare old and new reads over realistic rows, including nulls and
legacy values. A new constraint that refuses a write accepted today is a
behaviour change. The migration's risk counts in the PR's score (`ship.md`).

Old code keeps running while a deploy rolls out, and a revert must not lose
data. So moving a fact to a new shape takes four PRs, each started only once
the one before is live everywhere:

1. Add the new shape and write both. Backfill with a job that can run again and
   copies each row's current old value under that row's lock. Reads stay on the
   old shape.
2. Run the backfill again, compare old and new for every row, then switch reads.
   Keep writing both.
3. Stop writing the old shape.
4. Drop it.

A run ships one stage, writes its criteria for that stage, and lists the next
under remaining. If you cannot show that the stage before is live, do not start
the next. Stage 4, like any drop of stored data, is the user's call: list it,
never ship it unasked.

**Hot paths.** Same rows, order, totals, errors and freshness, from less work.
Record the query count or time before and after. Adding pagination, a cache
that can be stale, or moving work to a queue is a behaviour change.

## One owner per rule

This is one kind of ten, not the default. Wording, icons and short helpers do
not clear the bar on count alone.

To find copies, grep each rule's distinctive expression (the range check, the
column it writes, the route literal) across modules. A census of production
string literals found in 3+ files (env names, URL shapes) lists candidates
fast. When the literals are already guarded, run a token-window clone scan over
production code only (test items stripped, windows of about 38 tokens, one map
of window to sites): it finds the copied lookups and hooks the census misses.
Grep each hit's shape after, since two sites shown can be twelve.

Copies that already answer differently are not a refactor. If one is provably
wrong, the bug rule in `SKILL.md` applies. If it is unclear which is right, it
is a product question: list it under remaining. Before offering outcomes for
it, trace what each copy actually returns (how the pipeline maps the thrown
exception to a response), not the exception class, so every option exists.
