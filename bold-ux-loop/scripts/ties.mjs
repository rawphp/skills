// What dropping each step costs, worked out from the code. Used by timeline.mjs.
// Needs `files` (or `mergedFiles`) and `gone` on the steps. Sets on every step that can be dropped:
//   clash     the files that need a hand merge when it is dropped on its own, [] when it comes out cleanly
//   places    how many places in them have to be sorted out by hand
//   blockers  the later steps that changed those same lines
//   along     the later steps to drop with it so that no hand merge is left; null when there are too many, or no such set
import { execFile } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { promisify } from 'node:util'

export const TIED = 1 // raise it when this file gives different answers
const FEW = 5 // more than this to drop along is not an offer anybody takes, and working it out costs time
const run = promisify(execFile)
let free = Math.min(8, availableParallelism())
const queue = []
async function git(repo, ...args) {
  if (free) free--
  else await new Promise((go) => queue.push(go))
  try { return (await run('git', ['-C', repo, '-c', 'core.quotePath=false', '-c', 'merge.conflictStyle=merge', ...args], { maxBuffer: 1 << 28 })).stdout } finally { queue.length ? queue.shift()() : free++ }
}

// What `to` changed since `from`, put on top of `onto`. A clash gives the files, and a tree where they hold conflict markers.
async function apply(repo, onto, from, to) {
  const read = (out) => { const [tree, ...files] = out.split('\n').filter(Boolean); return { tree, files: [...new Set(files)] } }
  try { return read(await git(repo, 'merge-tree', '--write-tree', '--name-only', '--no-messages', `--merge-base=${from}`, onto, to)) } catch (e) {
    if (e.code !== 1) throw e
    return read(e.stdout)
  }
}

// The places that clash, per file, as line ranges in the tip.
async function clashes(repo, tip, tree, files) {
  const found = new Map(files.map((f) => [f, []]))
  for (const part of (await git(repo, 'diff', '--no-ext-diff', '--no-color', '--no-renames', '-U1000000', tip, tree, '--', ...files.map((f) => `:(top,literal)${f}`))).split(/^diff --git /m).slice(1)) {
    const places = found.get(part.match(/^\+\+\+ b\/(.*?)\t?$/m)?.[1])
    if (!places) continue
    let line = 0, from = 0
    for (const text of part.slice(part.search(/^@@ /m)).split('\n').slice(1)) {
      if (text.startsWith('+<<<<<<< ')) from = line + 1
      else if (from && text === '+=======') { places.push([from, line]); from = 0 }
      else if (/^[ -]/.test(text)) line++
    }
  }
  return found
}

export async function findTies(repo, tip, steps, last) {
  // The same commits as in the last build: the same answers.
  if (last?.tip === tip && last.tied === TIED && last.steps.map((s) => s.sha + s.kind).join() === steps.map((s) => s.sha + s.kind).join()) {
    return steps.forEach((s, i) => { const { clash, places, blockers, along } = last.steps[i]; if (clash) Object.assign(s, { clash, places, blockers, along }) })
  }
  const at = new Map(steps.map((s, i) => [s.sha, i]))
  await Promise.all(steps.map(async (s, i) => {
    if (!s.sha || !/round|extra/.test(s.kind)) return
    Object.assign(s, { clash: [], places: 0, blockers: [], along: [] })
    const { tree, files } = await apply(repo, tip, s.sha, `${s.sha}^1`)
    if (!files.length) return
    const found = await clashes(repo, tip, tree, files), tied = new Set()
    s.clash = files
    s.places = [...found.values()].reduce((n, list) => n + Math.max(1, list.length), 0) // a deleted or binary file is one place
    s.along = s.gone >= 0 ? null : await replay(repo, tip, steps, i, tied)
    await Promise.all([...found].map(async ([file, places]) => {
      const lines = places.filter(([a, b]) => b >= a).flatMap(([a, b]) => ['-L', `${a},${b}`])
      if (!lines.length) return
      for (const [sha] of (await git(repo, 'blame', '--first-parent', '-s', '-l', ...lines, `${s.sha}..${tip}`, '--', `${file}`)).matchAll(/^[0-9a-f]{40}/gm)) if (at.get(sha) > i) tied.add(at.get(sha))
    }))
    s.blockers = [...tied].sort((a, b) => a - b)
  }))
}

// Put every later step on top of the state before this one. Those that no longer fit are built on it.
async function replay(repo, tip, steps, i, tied) {
  const out = [], differs = new Set(steps[i].files) // the files that are not as they were in the run
  let head = `${steps[i].sha}^1`
  try {
    for (let j = i + 1; j < steps.length; j++) {
      const o = steps[j]
      if (!o.sha || o.gone >= 0 || (o.kind === 'revert' && steps.findIndex((x) => x.sha === o.reverts) > i)) continue
      const own = o.files ?? o.mergedFiles ?? []
      if (!own.some((f) => differs.has(f))) continue
      const { tree, files } = await apply(repo, head, `${o.sha}^1`, o.sha)
      if (!files.length) { head = tree; continue }
      if (!out.length) tied.add(j) // the first one that no longer fits always shares lines with it
      out.push(j)
      own.forEach((f) => differs.add(f))
      if (out.length > FEW || !/round|extra/.test(o.kind)) return null
    }
    // Only an offer when drop.mjs can do it: newest first, each on top of the last.
    head = tip
    for (const j of [...out].reverse().concat(i)) {
      const { tree, files } = await apply(repo, head, steps[j].sha, `${steps[j].sha}^1`)
      if (files.length) return null
      head = tree
    }
    return out
  } catch { return null } // an older git that cannot merge onto a tree
}
