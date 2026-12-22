# The timeline viewer

One HTML page per run. It steps through every round, from the start to the tip, with its screenshot, what is new, why, and a Keep or Drop choice; the commits no picture shows come last, in one list. Works on any run, old, finished or still going.

## Show a run

1. Find the loop folder: the one holding `LOG.md`, `RUNBOOK.md` and `BRIEF.md`. If the user did not name it:
   `find ~/EA/projects ~/.cache -maxdepth 7 \( -name node_modules -o -name vendor -o -name .git \) -prune -o -name RUNBOOK.md -print`
   Several matches: take the newest run in the project the user is talking about, and say which.
2. Build it: `node ~/EA/skills/bold-ux-loop/scripts/timeline.mjs <loop>`. If it prints a `NOTE` that a review was carried out, build again with the `--branch` it names. Add `--repo`, `--branch` or `--base` only when it says it can't work one out.
3. Open it: `open <loop>/timeline.html`. It needs the loop folder beside it, for its pictures and for `timeline-latest.js`, by which an open page learns of a newer one.
4. For anybody else, build with `--send`: it also writes a zip in the loop folder with the page and its pictures. Never send the loop folder: its `BRIEF.md`, `RUNBOOK.md` and `scratch/` are private. In the copy **Finish** gives a reply to send back. Tell the user its size, to unpack it before opening, that it is for a computer (a phone's file viewer may not show the pictures), and to look through it first, because the notes and screenshots go along as they are.

Tell the user this much, no more: it opens on the whole run, start and now. The space bar shows everything in turn; scroll, the arrow keys or the film go by round. `K` keeps, `D` drops, `C` says what to change and a press on the picture marks where. `B` flips before and after, `V` shows the next picture. The list at the top keeps to one screen; **Play** goes through it. **Finish** copies the request to paste back. It saves as they go. A long run offers its 8 biggest changes first, then one answer for the rest.

What they may ask about:

| They see | It means |
|---|---|
| Outlines | New or changed here; dashed on the before picture: changed or taken away. What only moved has none. |
| "Only live content changed" | A clock or terminal, not this round's work. |
| Small pictures beside the big one | The other views the round changed, and its own shots and clips. |
| All screens, in the list at the top | Each step at the screen it changed most. Pick a name for only the steps that changed that screen. |
| Before, Both, After | Without the change, both with a line to drag between them (or side by side), and with it. |
| Details | What a drop runs into, the full notes, loose ends, the commit, files and date. |
| "a little work", "a lot of work" under Drop | Later rounds changed the same lines, so you merge by hand. Arrows on the film go to those rounds. Nothing there: it comes out cleanly. It knows lines of code only: a later round can still use a dropped feature. |
| Film | Green bar: kept. Sunk, red line: dropped; later pictures still show that change, because they were taken with it in. Dot: no picture. The last stop, `+11`: all the commits no picture shows. |
| "11 commits no picture shows", "The other 35 changes" | The last stop: one answer for all that are left; press one to decide on it alone. |
| "The 8 biggest" | From 14 changes on: the most new on screen, or the hardest to take out later. No verdict. **Whole run** goes back to every round. |
| A picture pressed, or two fingers on it | It opens close up. Pinch, drag, press twice, or mark a place. |
| New, or a number in the tab's title | Landed since they were last here, in this browser, and not looked at yet. |
| "Round 7 is in", "Up to date" | An open page finds each rebuild within about 20 seconds: in the background it updates and keeps their place, else it offers **Show it**. It waits for more rounds until a build with `--done`, or 2 to 12 quiet hours. |
| "The pictures are not here", "is missing" | The page was opened without its folder or some of the pictures. Unpack the zip, or make a copy with `--send`. |
| Undecided steps | They stay in. |
| "2 taken out, 1 changed", "Not done" | Built from the picked branch, the page opens on their last request and what became of each part. Before is the app before that review. Not done: no commit names that round; the next request has it again. |

**Options**, or `?`, turns the outlines off and lists the keys.

**Runs with no `frames/` folder** predate fixed views: each round shows its own screenshots, so the screen may differ from step to step and there is no start and now of one. Say that. For true same-screen history, write a `views.mjs`, then for each commit in turn check it out in a throwaway worktree, start the app from it, and run `capture.mjs <loop> --worktree <path>`. That is slow; offer it, don't start it unasked.

## Drop changes

The user marks changes as Drop and pastes the request the viewer's Finish screen copies, or just names rounds. A `Why:` under a drop is their reason: go by it when a hand merge leaves a choice, and tell them if a kept round has the same fault. Their choices live in their browser: you know only what they tell you.

1. Run the command from the request: `node ~/EA/skills/bold-ux-loop/scripts/drop.mjs <loop> <sha>... --branch <branch>`. It creates `<branch>-picked`: the loop branch plus one revert commit per dropped change. The loop branch and all checkouts stay as they were, so a drop can be redone (`--as <name>`).
2. **On `FAIL ... clashes`** no branch was made. Later kept rounds edited the same lines. Resolve it by hand:
   - `git worktree add -b <branch>-picked <path> <branch>`, then `git revert --no-edit <sha>` for each dropped commit, newest first.
   - At each conflict keep the later rounds' work and remove only what the dropped round added. Read the dropped commit and the later commits the script listed before editing.
   - If a kept round only makes sense with the dropped one (it extends the dropped feature), stop and ask the user: drop both, or keep both.
3. In a worktree on the picked branch, run the repo's full gate. Tests the dropped round added go with it; a test from a kept round that now fails is a real break to fix in its own commit.
4. Start the app from that worktree (Set up, step 4) and run `node ~/EA/skills/bold-ux-loop/scripts/capture.mjs <loop> --worktree <path>`, then `timeline.mjs <loop> --branch <branch>-picked`. Look at each view and check that what was dropped is gone and nothing kept went with it. Then `open <loop>/timeline.html`, in the browser they reviewed in; a page they still have open offers it. It opens on before the review and now, keeps their choices, and asks only about what is new.
5. When they say it is right (Finish copies a go-ahead when nothing is left), open the PR from the picked branch, or if a PR is already open from the loop branch and the user wants the drops in it, fast-forward the loop branch to the picked one and push. Name the dropped rounds in the body.

## Answers to a copy

A text that starts "My answers on ..." comes from somebody who got a `--send` copy. It is their opinion, not the user's decision: say in a few lines what they want dropped and changed, and ask the user which to carry out, unless they already said. Then find the loop folder of that branch (Show a run, step 1) and go on as below and above, with `drop.mjs <loop> <the Drop hashes> --branch <branch>`. A `Where:` path is relative to the loop folder.

## Change what stays

The request can also list rounds to keep but change: `Change:` is what the user wants, `Where:` the place they pressed, in that picture. `before` means the picture from before the round, so they may want that part back.

1. Drops first, if there are any (steps 1 to 3 above), then work in that worktree on `<branch>-picked`. No drops: `git worktree add -b <branch>-picked <path> <branch>`.
2. For each one, open the picture and look at the place, read the commit, and find it in the app as it is now: a later round may have moved or replaced it. Make that change and no more, one commit each, with the line `This changes commit <full sha of the round>.` in its body: the page finds the answer to each request by it. Run `capture.mjs` after the drops and after every one of these commits, so that each has its own before and after. Ask when the words can mean two things.
3. Then steps 3 to 5 above: the gate, new pictures, look at each place yourself, and the PR, which names what was changed.

## What it reads

| Source | Gives |
|---|---|
| `git log --first-parent base..branch` | the steps: rounds, extra commits (with their message, and whether they touch only tests and docs), merges, reverts |
| the commits, replayed at build time (`ties.mjs`) | what each drop costs: places to merge by hand, the later steps on the same lines, and which to drop along |
| `LOG.md` | which commit is which round, its title, screens and notes (sorted by `notes.mjs`: "Now ..." is what is new, "Before ..." or the past tense is why, `Also fixed:` a fix; `Code:`, `Demo data:` and the like stay in the full notes) |
| `frames/<full sha>/<view id>.png` | the fixed views, from `capture.mjs` |
| `shots/round-NN-<label>.png` (or `.webm`, `.mp4`) | each round's own shots; `before` and `after` are the pair it compares, and so are `before-phone` and `after-phone` (or `phone`), for any name. A line `Shots: `round-NN-after.png` (what it shows), ...` in the round's log entry puts those words under the picture |
| the pictures themselves | what is new, gone or only moved since the one before (`changes.mjs` and `moves.mjs`, at build time; a rebuild only compares new ones) |
| `views.mjs` | view names, repo, branch and base |

The page is `assets/timeline.html` with a `/*file name*/` where each other file of `assets/` goes. Its look (`timeline.css`, top): one untinted grey surface and one sheet, no lines or boxes, and colour only for kept, dropped and changed, so the screenshots stay the loudest thing. The panel holds what a person needs to decide; all else goes in Details.

Tests: `node --test ~/EA/skills/bold-ux-loop/tests/*.test.mjs` with `PLAYWRIGHT_DIR=<a folder whose node_modules has playwright>`.
