#!/usr/bin/env node
// Make a new branch without the commits the user dropped in the viewer.
// Usage: drop.mjs <loop folder> <sha>... [--as <new branch>] [--branch <from>] [--repo <path>]
// Adds one revert commit per dropped commit on top of the loop branch, newest first.
// The loop branch and every checkout stay untouched. On a conflict it makes no branch.
import { fail, git, loadRun, parseArgs, tryGit, undo } from './run.mjs'

const { loop, rest, flags } = parseArgs(process.argv.slice(2), 'usage: drop.mjs <loop folder> <sha>... [--as <new branch>] [--branch <from>] [--repo <path>]')
if (!rest.length) fail('name at least one commit to drop')
const run = await loadRun(loop, flags)
const { repo } = run
const name = flags.as ?? `${run.branch.replace(/^origin\//, '')}-picked`
if (tryGit(repo, 'rev-parse', '--verify', `refs/heads/${name}`)) fail(`branch ${name} already exists; pass --as <another name>`)

const onBranch = run.steps.filter((s) => s.sha && s.kind !== 'start')
const drops = new Set(rest.map((sha) => {
  const hits = onBranch.filter((s) => s.sha.startsWith(sha))
  if (hits.length !== 1) fail(`${sha} matches ${hits.length} commits on ${run.branch}`)
  if (hits[0].kind === 'merge') fail(`${sha} is a merge; drop the commits it brought instead`)
  return hits[0]
}))

let head = run.tip
for (const step of onBranch.filter((s) => drops.has(s)).reverse()) {
  const label = `${step.sha.slice(0, 9)} ${step.round ? `round ${step.round.n}: ${step.round.title}` : step.subject}`
  const result = undo(repo, head, step.sha)
  if (result.files) {
    const later = git(repo, 'log', '--first-parent', '--no-merges', '--format=%h %s', `${step.sha}..${run.tip}`, '--', ...result.files.map((f) => `:(top)${f}`))
    fail(`${label}\n  clashes with work kept after it, in:\n  ${result.files.join('\n  ')}\n  commits that touched those files later:\n  ${later.split('\n').join('\n  ')}\n  No branch was made. Drop those too, or revert by hand in a worktree.`)
  }
  if (result.tree === git(repo, 'rev-parse', `${head}^{tree}`)) { console.log(`already gone  ${label}`); continue }
  head = git(repo, 'commit-tree', result.tree, '-p', head, '-m', `Revert "${step.subject}"`, '-m', `This reverts commit ${step.sha}.`)
  console.log(`dropped  ${label}`)
}
git(repo, 'branch', '--no-track', name, head)
console.log(`PASS ${name} at ${head.slice(0, 9)}: ${onBranch.length - drops.size} commits kept, ${drops.size} dropped. Run the gate on it before using it.`)
