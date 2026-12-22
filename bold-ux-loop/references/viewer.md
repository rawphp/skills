# The timeline viewer

One HTML page per run. It steps through every commit from the start state to the tip, with the screenshot, the commit (hash and GitHub link), what changed, and a Keep or Drop choice. Works on any run, old, finished or still going.

## Show a run

1. Find the loop folder: the one holding `LOG.md`, `RUNBOOK.md` and `BRIEF.md`. If the user did not name it:
   `find ~/EA/projects ~/.cache -maxdepth 7 \( -name node_modules -o -name vendor -o -name .git \) -prune -o -name RUNBOOK.md -print`
   Several matches: take the newest run in the project the user is talking about, and say which.
2. Build it: `node ~/EA/skills/bold-ux-loop/scripts/timeline.mjs <loop>`. Add `--repo`, `--branch` or `--base` only when it says it can't work one out.
3. Open it: `open <loop>/timeline.html`. It loads its pictures from the loop folder, so to share it, send the folder.

Tell the user the controls in one line: it opens on the whole run: the start and now of the view that differs most (a line to drag between them) beside every round by name with what they decided, and which rounds landed since they last opened it. The small pictures beside it are the other views that changed and **Every round**: all rounds at once, each cut to the place it changed (`B` turns them all to before, a press goes to that round; a run without fixed views opens on it). **Whole run** (or `Home`) comes back here from any step. From there scroll, arrow keys, or the film under the picture to move through time (a frame per step, cut to the place it changed; press one or drag along it, and on a phone or a very long run it slides under the finger; a green bar is kept, a sunk frame with a red line is dropped, a dot changed nothing in the pictures, filled while it is still to decide); beside the picture is what the round made new, then **Why** and **Also fixed** (picked from its log, word for word; **Full notes** has all of it); each step opens on the screen it added or else the view it changed most (a clock or a terminal that changes at most steps does not count, and the caption says so when nothing else changed), with what is new or changed outlined (content that was only pushed along is not); `B` (or the buttons under the picture) flips between before and after in the same place: what only moved glides across, and dashed outlines on the old picture mark what was changed or taken away; the small pictures beside the big one (under it on a phone) are the other views it changed and the round's own shots, clips too: press one, or `V` for the next, and it opens in the same place with its own before and what the log says about it; and `K` keeps it or `D` drops it and moves on to the next step not yet decided (`U` undoes, `N` skips to the next one left). The line above the buttons is for their own words (`C`): what should change in a round that stays, or why one goes; while they write, a press on the picture marks the place, and it is all saved as they type. Under **Drop** it says whether the change comes out cleanly or how big the hand merge is; arrows over the film go from it to the later rounds that changed the same lines, and the row above the buttons opens their pictures and, when a few more drops would avoid the merge, offers those too (so does **Finish**). The page counts what is decided and, opened again, goes on where they stopped, with any new rounds marked New. **Finish** lists what goes and what should change, with a picture each, and copies the request; steps they never decided stay in. **Before, after** and **Start and now** (beside the list of views at the top, on a phone under **Options**) put a divider on the picture to drag; narrow pictures sit side by side instead. The list at the top stays on one view; its first entry goes back to following what each step changed most. **Options** has the outlines, skipping steps without a change, playing the run, and the keys. For a long run, suggest **Every round** first.

**Runs with no `frames/` folder** predate fixed views. The viewer shows each round's own screenshots instead, so the screen may differ from step to step and there is no start and now of one. Say that. To get true same-screen history for one, write a `views.mjs`, then for each commit in turn check it out in a throwaway worktree, start the app from it, and run `capture.mjs <loop> --worktree <path>`. That is slow; offer it, don't start it unasked.

## Drop changes

The user marks changes as Drop and pastes the request the viewer's Finish screen copies, or just names rounds. A `Why:` under a drop is their reason: go by it when a hand merge leaves a choice, and tell them if a kept round has the same fault. Their picks live in their browser, so you only know what they tell you.

1. Run the command from the request: `node ~/EA/skills/bold-ux-loop/scripts/drop.mjs <loop> <sha>... --branch <branch>`. It creates `<branch>-picked`: the loop branch plus one revert commit per dropped change. The loop branch and all checkouts stay as they were, so nothing is lost and a drop can be redone differently (`--as <name>`).
2. **On `FAIL ... clashes`** no branch was made. Later kept rounds edited the same lines, which is common for early rounds. Resolve it by hand:
   - `git worktree add -b <branch>-picked <path> <branch>`, then `git revert --no-edit <sha>` for each dropped commit, newest first.
   - At each conflict keep the later rounds' work and remove only what the dropped round added. Read the dropped commit and the later commits the script listed before editing.
   - If a kept round only makes sense with the dropped one (it extends the dropped feature), stop and ask the user: drop both, or keep both.
3. In a worktree on the picked branch, run the repo's full gate. Tests the dropped round added go with it; a test from a kept round that now fails is a real break to fix in its own commit.
4. Start the app from that worktree (Set up, step 4) and run `node ~/EA/skills/bold-ux-loop/scripts/capture.mjs <loop> --worktree <path>`, then `timeline.mjs <loop> --branch <branch>-picked`. The last step now shows the app without the dropped changes. Look at each view and check that they are gone and nothing kept went with them.
5. Open the PR from the picked branch, or if a PR is already open from the loop branch and the user wants the drops in it, fast-forward the loop branch to the picked one and push. Name the dropped rounds in the body.

## Change what stays

The request can also list rounds to keep but change: `Change:` is what the user wants, `Where:` the place they pressed, in that picture. `before` means the picture from before the round, so they may want that part back.

1. Drops first, if there are any (steps 1 to 3 above), then work in that worktree on `<branch>-picked`. No drops: `git worktree add -b <branch>-picked <path> <branch>`.
2. For each one, open the picture and look at the place, read the commit, and find it in the app as it is now: a later round may have moved or replaced it. Make that change and no more, one commit each. Ask when the words can mean two things.
3. Then steps 3 to 5 above: the gate, new pictures, look at each place yourself, and the PR, which names what was changed.

## What it reads

| Source | Gives |
|---|---|
| `git log --first-parent base..branch` | the steps: rounds, extra commits, merges, reverts |
| the commits, replayed at build time (`ties.mjs`) | what each drop costs: places to merge by hand, the later steps on the same lines, and which to drop along |
| `LOG.md` | which commit is which round, its title, screens and notes (sorted by `notes.mjs`: "Now ..." is what is new, "Before ..." or the past tense is why, `Also fixed:` a fix; `Code:`, `Demo data:` and the like stay in the full notes) |
| `frames/<full sha>/<view id>.png` | the fixed views, from `capture.mjs` |
| `shots/round-NN-<label>.png` (or `.webm`, `.mp4`) | each round's own shots; `before` and `after` are the pair it compares, and so are `before-phone` and `after-phone` (or `phone`), for any name. A line `Shots: `round-NN-after.png` (what it shows), ...` in the round's log entry puts those words under the picture |
| the pictures themselves | what is new, gone or only moved since the one before (`changes.mjs` and `moves.mjs`, at build time; a rebuild only compares new ones) |
| `views.mjs` | view names, repo, branch and base |

The look (`timeline.css`, top): one untinted grey surface and one sheet, no lines or boxes, and colour only for kept, dropped and changed. Keep it that way, so the screenshots stay the loudest thing.

Tests: `node --test ~/EA/skills/bold-ux-loop/tests/*.test.mjs` with `PLAYWRIGHT_DIR=<a folder whose node_modules has playwright>`.
