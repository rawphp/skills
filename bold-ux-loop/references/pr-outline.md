# PR body outline

Built from `LOG.md` and the review flags in `RUNBOOK.md`. Lead with what the reviewer must decide; the round list goes last, folded.

1. **Opening** (2 to 3 sentences): what the loop was, one commit per round so any round reverts alone, the diff size (files, +/-, backend share), and "read it commit by commit".
2. **Decisions only you can make**: product and spec calls the rounds made: things now visible to a new audience, privacy edges, one-click writes that used to confirm, wording read from rules the agent guessed at. One bullet each, with the round number. A change that alters the user's live data on merge (a schema that migrates on open) goes first, as "back up the data before merging".
3. **Needs a security look**: auth, middleware and public-path changes, and every new or widened backend read with who can call it.
4. **Scale to check**: removed paging or filters, requests per page that grow with the data, unpaged lists, uncached heavy reads. Name the real size the demo never reached.
5. **Found, not fixed**: pre-existing bugs and footguns the rounds hit.
6. **Checks**: the final gate's numbers on the named tip SHA, the checkpoint history, and how visual checks were done, including which states were only mocked.
7. **Every round**: a `<details>` list of `N. title` with its commit SHA, dropped rounds marked as dropped, then fix commits and any commits that came from outside the loop.
