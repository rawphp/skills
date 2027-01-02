# Mutation pass

Asks: **do the tests actually fail when the code is wrong?**

You work in the detached worktree the packet names, never in the maker's, and only there. The packet lists at most 12 mutants, each a one-line change to production code, and gives you 20 minutes of wall clock.

Before the first mutant, run the tests you will filter to on the unmutated tree, and trust no kill until they are green. A red baseline is often the setup: a sibling binary only a full build makes, or a copied test config that still points at the original tree. Build what is missing, or leave that test out of the filter.

For each mutant, in order, one command each so you can read a message between them:

1. Apply the mutant with a single edit, by line number (`sed '487s/…/…/'`), and check `git diff --stat` shows one insertion and one deletion: a pattern over the whole file hits similar lines, and the tests that then fail look like kills. Build it only from names already in scope, since a missing import fails every test and proves nothing.
2. Run only the tests that can see it, by name filter, with a timeout. Never the whole suite, never the gate, never a flake loop.
3. Record `killed` (a test failed) or `survived` (all green). A kill counts only when the targeted test fails, not when everything does. Then restore the file with `git checkout -- <path>`.

A command killed by its timeout leaves the mutant in the file: run `git status --porcelain` and restore before trusting the next result.

When each build is slow, put every mutant in one build behind an environment variable read at run time, compile once, and run the tests once per value, with a run with no mutant as the baseline. Restore the source and re-run the tests on it at the end.

When a mutant survives although a test names that exact rule, read the test's fixture before asking for a new test: it may leave empty a field real data always carries. To re-run a survivor after a fix, check out the new tip (`git checkout --detach <tip>`); a test file copied in spoils the one-line diff check.

Stop at the time limit. Report every mutant as `killed`, `survived` or `unreached`. A survivor's finding names the test that should have failed, with the mutant as its scenario, class `cannot-fail`, severity blocker.

End on a clean `git status` in your worktree. Kill only processes you started, by pid. Report once, as your final message, in the finding contract's verdict shape.
