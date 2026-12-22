# Cutting work so it builds in parallel

A link costs a whole build, gate, review and merge before the next issue starts. So a link has to be earned, and the cut aims for **at least 80% of the buildable queue waiting on nothing else in the queue**. Measure it, do not judge it by eye:

```sh
python3 scripts/parallel_share.py OWNER/REPO                 # the filed queue
python3 scripts/parallel_share.py OWNER/REPO --drafts DIR    # DIR/<number>.md bodies, before pushing them
```

`--drafts` scores issues already on the tracker. For a new spec, count from the manifest: issues with no dep on another issue in it, over all of them.

## Is the dependency real?

Ask one question for each link: **on today's base plus what this body carries, can this issue be written, tested and merged with a green gate while the other is still open, and leave base correct?** Yes means no link. "Correct" means nothing half-built is reachable by a user and no safety rule is claimed before it holds.

These are not dependencies. Drop the link:

| Written as | Why it is not one |
|---|---|
| "Edits the same file", "the previous edit to this table or baseline" | Foundry sends a pull request that conflicts with its base back to its own session to merge. Name each issue's anchor instead |
| "Last issue in the spec's line", "comes after task 4" | Order in a document is not a need for code |
| "Takes the next protocol number, migration number or ADR number" | Say in the body: take the next free one on base, and renumber on merge if it was taken |
| "Docs come last" | Each issue writes the docs for what it builds. No closing docs issue |
| "The page needs the route", "the reader needs the writer" | It needs their shape. Carry the contract (below) |
| "Adds one more item to a list the other also adds to" | Both add their own. The merge keeps both |
| "Nothing uses it until the other lands" | Unused and tested is fine on base |

These are real. Keep the link and write the reason after it:

- it calls behaviour, not a shape, that only the other issue builds, and a fake of it would prove nothing;
- both rewrite the body of the same function, or one moves or deletes a file the other edits;
- it deletes what the other still uses, or turns on what the other makes safe;
- its facts come from the other's result (a measurement, a person's decision).

## Removing a real dependency

Try these in order. Stop at the first that works.

1. **Move the piece.** Put the criterion that needs the other issue's code into the other issue, or bring the small thing both need (a store reader, an enum variant) into the one that uses it. Only an issue nobody has claimed can take a criterion.
2. **Carry the contract.** When only a shape is needed, write it in both bodies under a `Contract` line in `## Notes`, letter for letter the same: the exact signature, type, JSON example, route, file path. The owner builds it. The user builds against it with a fixture or fake, and says: "If #N has merged, use its version. If not, add exactly this in `<path>` and nothing more." A web issue needs only the JSON. Check the contract against base and the spec, because two builds will now trust it.
3. **Fold.** A small issue whose only purpose is to extend its one blocker belongs in that blocker, if the result still fits `limits.minutes` and one review. Never fold to raise the share: a fold that joins two things a person would review apart hides a queue inside an issue.
4. **One join.** What truly needs several parts running together (the driver, the end-to-end test, turning the flag on) goes in one last issue per spec. The parts link to nothing, the join links to them. A second issue needing the same parts links to the parts, not to the join.
5. **A small base issue first,** only when three or more issues need the same real code. It holds that code and nothing else, so it merges fast.

A blocker that is already `factory:building` or `factory:pr-open` is a short wait: keep the link when the need is real, and do not design around it.

## Ends that stay safe

- A flag, a protocol constant or a "supported" fact goes in the issue that completes what it promises, never in an earlier one.
- With the parts in any order, base must work after each merge. Walk two orders, the join's parts forward and reversed, before filing.
- Two pull requests can merge with no text conflict and still break base: one adds an enum variant, the other an exhaustive match, a full struct literal or a pinned list. Name the pair in both bodies and say to rerun the type check after every merge of base.
- Code nothing calls yet must pass the gate. Read the lint rules first (Rust's dead-code warning, an unused-export check) and say in the body how the part stays clean, such as a `pub` path in a library crate.
- Two unlinked issues must not both build the same thing. Each contract has one owner, named in both bodies.
- Two unlinked issues must not have criteria that fail each other: a grep that must print nothing, a pinned count, a full-list equality. Word them for the issue's own lines ("no line this issue owns"), not for the whole file.

## Loop

1. Run the script (or count the manifest). For every issue under `chained`, write the reason its link is real.
2. No reason from the list above: drop the link. A reason: try the five removals.
3. Run it again. Stop at 80% or more, or when every link left has a reason and no removal fits; then report the share and those reasons.

`held` issues wait on a person or a parked issue. Rewriting cannot free them, so report each with who must act. When an issue is held only by a link that is not real, drop the link.
