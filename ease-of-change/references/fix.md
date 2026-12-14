# Action: fix — procedure

Read before the first edit of a **fix** run. The hard rules stay in `SKILL.md`.

## Steps

1. **Ensure baseline exists.** If HTML/JSON missing or older than 7 days, run **test**
   first (or re-run measure script only if PEI scores already exist in-session).

2. **Pick target** from JSON `top_score` / `god`, skipping:
   - pure generated/vendor paths
   - test-only files (unless the peel is extracting production code those tests lock)
   - files the user excluded

   Default pick: highest **score** production path that is also over size budget
   (see `references/scorecard.md` ceilings).

3. **Create a branch before any edits** (from up-to-date default branch):

```bash
git fetch origin
git checkout <default-branch>   # main or master — detect from repo
git pull --ff-only
git checkout -b ease/peel-<short-slug>
```

Branch naming: `ease/peel-<slug>` where `<slug>` is a short kebab from the target
(e.g. `ease/peel-quote-service`, `ease/peel-visit-detail`). If the name collides, append
a short date or sequence.

If already on a non-default branch with unrelated work, **stop** and ask before
branching off it — do not mix peels into foreign WIP.

4. **State the peel plan in one short block** before editing:

```text
Branch: ease/peel-<slug>
Target: <path> (score=…, churn=…, LOC=…)
Change type: extract | split | unify-pattern | thin-layer
Success: LOC under budget OR score drop after re-measure; behavior unchanged
Verify: <focused test command(s)>
Ship: branch + PR (required)
```

5. **Pin behaviour first** when the target is not covered. Break one branch of the
   code you are about to move, run the focused tests, restore. If nothing goes
   red, write characterisation tests on the unchanged code: assert what it
   returns today, quirks and wrong-looking answers included, and note those in
   the PR instead of fixing them. Commit the tests alone
   (`test: pin <target> behaviour`) before the peel.

   Then **implement** the smallest safe peel:
   - Extract cohesive collaborator / component / module
   - Update call sites
   - Keep public API stable unless the repo already wants a rename
   - Add/adjust tests that lock the extracted seam

6. **Verify:**

```bash
# Project-specific — use the repo’s focused test command for touched files only
```

Fix failures before continuing. Never skip or weaken tests.

7. **Re-measure** (commit report artifacts only if the repo already tracks them under
   `docs/reports/`; otherwise leave untracked or omit from the PR):

```bash
python3 "<skill-dir>/scripts/measure_hotspots.py" \
  --repo "<repo-root>" \
  --days 90 \
  --out "<out-dir>"
```

8. **Commit on the peel branch** (after focused tests pass):

```bash
git add <touched paths>
git commit -m "$(cat <<'EOF'
refactor: peel <short target> to improve ease of change

Reduce hotspot LOC/churn surface for <path>. Behavior unchanged.
EOF
)"
```

9. **Push and open a PR** (required — fix is not done without this):

```bash
git push -u origin HEAD
gh pr create --title "refactor: peel <short target> (ease of change)" --body "$(cat <<'EOF'
## Summary
- Peels hotspot `<path>` to improve ease-of-change / PEI locality
- Before → after: LOC=… score=… → LOC=… score=…

## Change type
extract | split | unify-pattern | thin-layer

## Testing
- Focused tests: `<commands>` (pass)
- Re-measured hotspots via ease-of-change measure script

## Risk: n/5
Structural peel; behavior unchanged.

## How to revert
`git revert <sha>`

## Notes
- Behavior should be unchanged (structural peel only)
- Next recommended peel: …

EOF
)"
```

Use the host repo’s default base branch. If `gh` is unavailable, push the branch and
open the PR via the host’s equivalent; do not mark fix complete without a PR URL.

10. **Report delta + PR:**

```text
Branch: ease/peel-<slug>
PR: <url>
Target: …
Before: LOC=… score=…  →  After: LOC=… score=…
PEI: (re-score touched catalog type if possible; else note structural delta only)
Next recommended peel: …
Report: <html path>
```

## Anti-patterns

- Peel on `main`/`master` without a branch
- Local commits only — no push/PR
- Peeling code no test would catch changing
- Rewrite unrelated modules “while here”
- Big-bang domain reorg without a measure baseline
- Chasing PEI 5.0 on multi-tenant money apps
- “Fix” = more docs only with no size/churn reduction
- Silent behavior changes in money, tenancy, permissions, or integrations
- Merging the PR without explicit user request

## When fix should stop and hand back

- Target needs product/API decision
- Peel would touch >~20 files without clear seam
- Focused tests fail and root cause is unclear after two honest attempts
- Weighted PEI already ≥ 4.0 and only low-band hotspots remain (say so)
- Cannot create branch/PR (no remote auth, dirty unrelated tree) — report block; do not
  pretend the fix shipped

If work started and must abort: leave the branch unpushed or open a draft PR marked
blocked — never dump incomplete peels onto the default branch.
