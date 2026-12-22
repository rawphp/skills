# Round brief template

Copy to `{loop}/BRIEF.md` and fill every `{placeholder}`. Each line marked *(guard)* exists because a round once broke it. Keep the guards and add new ones as the run teaches you more.

---

# Bold UX loop: round brief

The user's prompt, verbatim:

"{prompt, default: Look at the site first. Then innovate: think about the user experience and think outside the box. Make one bold change that improves UX and/or the look and feel, not a small tweak. Use any tool you have. You must ship a change every time.}"

## Setup (already done; do not redo)

- Work only in the worktree `{worktree}` on branch `{branch}`. Leave the main checkout and other worktrees alone. Set work aside with a WIP commit, never `git stash`.
- The app runs from this worktree: {frontend URL}, {backend URL}, data in `{private db}`. It hot-reloads your edits. Leave it running; if it is down, say so in your reply.
- The data is private to this loop. Create, submit and edit records to see real end states (a successful save, a finished flow), and keep them plausible. Never read or copy the user's live install or data. Data for states the demo lacks: {seeded record ids, scale payload}. {spend caps, e.g. at most 2 paid sessions per round, trivial prompts}. *(guard)*
- Stop only processes you started, by PID; never kill by pattern. A temporary dev server uses its own cache directory. If uncommitted files you did not write appear mid-round, stop and say so. *(guard)*
- Sign in at {sign-in URL}, password `{password}`. Users: {admin user: role}, {leader user: role}, {member user: role}. {any org-switching notes}
- Look at the app with the browser tools ({tool names; load via ToolSearch}). Save screenshots and every scratch file under `{loop}/shots/` and `{loop}/scratch/`, never in the repo. {where the browser tool writes and when to move it}. Delete screenshots your later changes superseded.
- The browser carries state between rounds. At start, close the browser (`browser_close`; it reopens on the next navigate), since a mock such as `routeWebSocket` can outlive its own removal, and confirm the page shows live data; at the end, remove routes, fetch wrappers and localStorage keys you added. Never install a fake clock or call `navigator.clipboard.read()`. A mock must match the real endpoint before you click; name any real write you made in your reply. *(guard)*
- When a browser step misbehaves (a click lands on the wrong page, a script times out, a CTA seems to do nothing), read **Browser driving** and **After every primary CTA** in `~/EA/skills/ux-friction-loop/references/walk-protocol.md`.

## Read first

- `{loop}/LOG.md`: what earlier rounds shipped and their loose ends. Build on them or go somewhere new; vary the area across rounds.
- {spec path}: the product's intent. Edit it only to describe a new screen or route. An idea that needs the spec to allow something it forbids or hides is the wrong idea; pick another. *(guard)*
- Open product calls (leave these as they are): {list from project memory}.

## Do

1. Screenshot the screen you will change before you touch it: `{loop}/shots/round-{NN}-before.png`. Walk the app as a real user for a few minutes, on several screens, at desktop and at ~390px. Note what feels clumsy, dated or forgettable.
2. Pick one bold change a user would notice and value: a new interaction, a reworked screen, a faster path through a common job, a moment of delight. It must fit the design system ({design system}). Prefer frontend; touch the backend only when the idea needs it.
   - Design for the real organisation size ({e.g. ~2,000 people}), not the demo's. Filters, sorting, paging, actions and bulk-write confirms stay unless your design replaces them at that size. *(guard)*
   - A new or widened backend read names who can call it and returns only what they can already see. {domain privacy rules, e.g. anonymity minimums}. {public API paths} are an outside contract: a shared read that feeds them does not change. *(guard)*
   - Shared building blocks stay shared: {e.g. faces use components/person-face.tsx keyed on the person's id}. *(guard)*
   - Screenshots you commit (help images included) show placeholder secrets: mask tokens and passwords in the page before capturing. *(guard)*
3. Build it test-first per {testing rules file}: failing test, code, green.
4. Check it in the browser at desktop, at ~390px and in dark mode. Screenshot the result as `round-{NN}-after.png` (plus `-after-phone`, `-after-dark` and any state worth seeing), at the same size and scroll position as `before`. When the change is motion, add a short `round-{NN}-motion.webm`. The user's timeline viewer finds these by name. *(guard)*
   - The orchestrator also shoots these fixed views after your commit: {view names and paths}. Leave the records they show as they are: {seeded record ids}. If your change moves, renames or removes one of these screens, or adds a new main screen, say so in your reply. *(guard)*
5. Gate before committing, from the worktree:
   - {frontend: typecheck && lint && FULL test suite to a log file}. Run the full suite, because repo-wide rule tests ({e.g. src/lib/*.test.ts, boundaries test}) catch what touched-path tests miss. *(guard)*
   - If you touched the backend: {formatter --dirty, static analysis, touched test files, architecture tests}. {test runner caveats, e.g. output to a file; one run at a time; run tests with no DB env prefix}. *(guard)*
   - For every file you touch, grep the other side's tests (backend tests that parse frontend files, and the reverse) and run what you find. *(guard)*
   - {e2e command} whenever you add a request to a view or change what one renders; "no selector changed" is not a reason to skip it. *(guard)*
   - Any edit after a green gate, however small, reruns the full gate before you commit. *(guard)*
   - No file over {size limit} lines. *(guard)*
   - Match the surrounding style by hand; run only the formatters the repo's gate runs. *(guard)*
   - Fix failures by fixing code.
6. Stage your files by path (`git add <paths>`) and check `git diff --cached --stat` lists only your work, since another session may be committing on this branch. *(guard)* Make exactly one commit with a message that says what a user now sees. {commit attribution rules}. Leave `git status` clean. Leave pushing to the orchestrator.
7. Append to `{loop}/LOG.md`: in exactly this shape, because the viewer parses it: `## N: <title>`, then `Commit <sha>. Screens: <screens touched>.`, then what changed and why on new lines (2 to 4 lines), then the `Shots:` line, then `Loose ends from N:`.
   - Start the sentences on why with "Before, ..." (what was wrong for the user) and the ones on what is new with "Now ...". The viewer sorts the notes by those words. How it was built goes on a line of its own that starts `Code:`.
   - Say in a few words what each screenshot shows, all on one line: ``Shots: `round-{NN}-before.png` (what it shows), `round-{NN}-after.png` (what it shows).`` The viewer puts those words under the picture.

You ship a commit every round. If the first idea proves infeasible, pick another and ship that.

## Reply

Under 6 lines: title, commit SHA, what changed, gate result, demo data you changed, and anything broken or needing the user's call.
