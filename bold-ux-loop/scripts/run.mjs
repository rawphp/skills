// Reads one bold-ux-loop run (loop folder + git) into an ordered list of steps.
// Shared by capture.mjs, timeline.mjs and drop.mjs.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const git = (repo, ...args) =>
  execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).trimEnd()

export const tryGit = (repo, ...args) => {
  try { return git(repo, ...args) } catch { return null }
}

export function fail(message) {
  console.error(`FAIL ${message}`)
  process.exit(1)
}

// `<loop> a b --flag value` -> { loop, rest: [a, b], flags: { flag: value } }
export function parseArgs(argv, usage) {
  const rest = [], flags = {}
  for (let i = 0; i < argv.length; i++) {
    if (/^--(done|send)$/.test(argv[i])) flags[argv[i].slice(2)] = true
    else if (argv[i].startsWith('--')) flags[argv[i].slice(2)] = argv[++i]
    else rest.push(argv[i])
  }
  if (!rest.length || 'help' in flags) { console.error(usage); process.exit(2) }
  const loop = resolve(rest.shift())
  if (!existsSync(join(loop, 'LOG.md'))) fail(`no LOG.md in ${loop}: not a bold-ux-loop folder`)
  return { loop, rest, flags }
}

export async function loadConfig(loop) {
  const file = join(loop, 'views.mjs')
  return existsSync(file) ? (await import(pathToFileURL(file))).default : null
}

export function parseLog(text) {
  const heads = [...text.matchAll(/^## (\d+)\s*[:.]?\s*(.*)$/gm)]
  return heads.map((h, i) => {
    const section = text.slice(h.index + h[0].length, heads[i + 1]?.index ?? text.length).trim()
    const [body, ...loose] = section.split(/^Loose ends[^\n:]*:/m)
    const sha = body.match(/\bCommit:?\s*`?([0-9a-f]{7,40})\b/i)?.[1] ?? null
    const screens = body.match(/\b(?:Screens|Pages|Parts|Views)(?: touched)?:\s*(.+)/)?.[1].replace(/\s*\bShots:.*$/, '') ?? ''
    const what = body.split('\n').filter((l) => !/^\W*(Commit|Screens|Pages|Parts|Views|Shots)\b[^.]*?:?/i.test(l)).join('\n').trim()
    return { n: +h[1], title: h[2].trim(), sha, screens, what, loose: loose.join('\n').trim(), told: tellShots(body) }
  })
}

// "Shots: `round-01-after.png` (what it shows), ..." -> { after: 'What it shows' }
function tellShots(text) {
  const told = {}
  for (const m of text.matchAll(/round-?0*\d+[-_]([\w.-]+?)\.(?:png|jpe?g|webp|mp4|webm)`?\s*\(/gi)) {
    let depth = 1, end = m.index + m[0].length
    const from = end
    for (; end < text.length && depth; end++) depth += { '(': 1, ')': -1 }[text[end]] ?? 0
    const says = text.slice(from, end - 1).trim()
    if (!depth && says) told[m[1].toLowerCase()] ??= says.replace(/^`?\p{Ll}/u, (c) => (c[0] === '`' ? c : c.toUpperCase()))
  }
  return told
}

// Old runs have no views.mjs: find the repo that knows a commit the log names.
function inferRepo(loop, notes, sha) {
  const candidates = []
  for (let d = loop; d !== dirname(d); d = dirname(d)) candidates.push(d)
  for (const [p] of notes.matchAll(/(?<![\w:./~-])~?\/[\w.-]+\/[^\s`'",;:)]+/g)) {
    let d = p.replace(/^~/, process.env.HOME)
    while (!existsSync(d)) d = dirname(d)
    candidates.push(d)
  }
  return [...new Set(candidates)].find((d) => statSync(d).isDirectory() && tryGit(d, 'cat-file', '-e', `${sha}^{commit}`) !== null)
}

function inferBranch(repo, notes, sha) {
  for (const [, name] of notes.matchAll(/\bbranch:?\s+`?([\w./-]+[\w-])/gi)) {
    for (const ref of [name, `origin/${name}`]) {
      if (tryGit(repo, 'merge-base', '--is-ancestor', sha, `refs/${ref === name ? 'heads' : 'remotes'}/${ref}`) !== null) return ref
    }
  }
  return null
}

export async function loadRun(loop, flags = {}) {
  const config = await loadConfig(loop)
  const logText = readFileSync(join(loop, 'LOG.md'), 'utf8')
  const rounds = parseLog(logText)
  const notes = ['RUNBOOK.md', 'BRIEF.md'].map((f) => join(loop, f)).filter(existsSync).map((f) => readFileSync(f, 'utf8')).join('\n') + logText

  const known = rounds.filter((r) => r.sha)
  const found = flags.repo ?? config?.repo ?? (known.length ? inferRepo(loop, notes, known[0].sha) : null)
  if (!found || !existsSync(found)) fail(known.length || config ? 'cannot find the git repo for this run; pass --repo <path>' : 'this run has no logged rounds and no views.mjs: nothing to show')
  const repo = git(found, 'rev-parse', '--show-toplevel') // merge-tree prints paths relative to where it runs
  const lastSha = known.map((r) => r.sha).reverse().find((s) => tryGit(repo, 'cat-file', '-e', `${s}^{commit}`) !== null)
  let branch = flags.branch ?? config?.branch ?? (lastSha && inferBranch(repo, notes, lastSha))
  if (branch && !tryGit(repo, 'rev-parse', '--verify', `${branch}^{commit}`)) {
    if (flags.branch) fail(`no branch ${branch} in ${repo}`)
    branch = tryGit(repo, 'rev-parse', '--verify', `origin/${branch}^{commit}`) ? `origin/${branch}` : null
  }
  const tip = git(repo, 'rev-parse', `${branch ?? lastSha ?? fail('no branch and no round commit found; pass --branch')}^{commit}`)
  const base = git(repo, 'rev-parse', `${flags.base ?? config?.base ?? `${known[0].sha}^1`}^{commit}`)

  // The branch the loop itself worked on, when another one is asked for.
  const home = config?.branch ?? (flags.branch && lastSha ? inferBranch(repo, notes, lastSha) : branch)

  return { loop, config, repo, home, branch: branch ?? tip.slice(0, 9), tip, base, rounds, title: logText.match(/^# (.+)$/m)?.[1] ?? basename(loop), steps: readSteps(repo, base, tip, rounds) }
}

// A commit's own message as paragraphs: its fixed line breaks joined, its trailers left out.
const tidy = (body) => body.split(/\n\s*\n/).map((p) => p.split('\n').filter((l) => !/^([A-Z][\w-]+-by: |This (changes|reverts) commit )/i.test(l)).join('\n').replace(/\n(?!\s*(?:[-*•]|\d+[.)]))\s*/g, ' ').trim()).filter(Boolean).join('\n')

function readSteps(repo, base, tip, rounds) {
  const read = (...range) => git(repo, 'log', '--first-parent', '--format=%H%x1f%P%x1f%aI%x1f%s%x1f%b%x1e', ...range)
    .split('\x1e').map((r) => r.trim()).filter(Boolean).map((r) => {
      const [sha, parents, date, subject, body] = r.split('\x1f')
      return { sha, date, subject, merge: parents.includes(' '), body: tidy(body ?? ''), reverts: body?.match(/This reverts commit ([0-9a-f]{40})/)?.[1] ?? null, changes: [...(body ?? '').matchAll(/This changes commit ([0-9a-f]{7,40})/g)].map((m) => m[1]) }
    })
  const commits = base === tip ? [] : read('--reverse', `${base}..${tip}`)
  const unmatched = new Map(rounds.map((r) => [r.n, r]))
  const claim = (test) => {
    const hit = [...unmatched.values()].find(test)
    if (hit) unmatched.delete(hit.n)
    return hit
  }
  for (const c of commits) c.round = claim((r) => r.sha && c.sha.startsWith(r.sha))
  // A rebase or amend moves the hash; the subject still names the round.
  const subjects = new Map([...unmatched.values()].filter((r) => r.sha).map((r) => [r.n, tryGit(repo, 'log', '-1', '--format=%s', r.sha)]))
  for (const c of commits) if (!c.round && !c.merge && !c.reverts) c.round = claim((r) => subjects.get(r.n) === c.subject)

  const steps = commits.map((c) => ({ ...c, kind: c.round ? 'round' : c.merge ? 'merge' : c.reverts ? 'revert' : 'extra' }))
  // A logged round whose commit is gone keeps its place in the story.
  for (const r of unmatched.values()) {
    const at = steps.findIndex((s) => s.round && s.round.n > r.n)
    steps.splice(at < 0 ? steps.length : at, 0, { sha: null, loggedSha: r.sha, kind: 'round', round: r, subject: r.title, date: null })
  }
  return [{ ...read('-1', base)[0], kind: 'start' }, ...steps]
}

// Undo `sha` on top of `onto` without touching any checkout.
// -> { tree } when it comes out cleanly, { files } when it conflicts.
export function undo(repo, onto, sha) {
  try {
    return { tree: git(repo, 'merge-tree', '--write-tree', `--merge-base=${sha}`, onto, `${sha}^1`).split('\n')[0] }
  } catch (e) {
    if (e.status !== 1) throw e
    const out = git1(repo, 'merge-tree', '--write-tree', '--name-only', '--no-messages', `--merge-base=${sha}`, onto, `${sha}^1`)
    return { files: [...new Set(out.split('\n').slice(1).filter(Boolean))] }
  }
}
const git1 = (repo, ...args) => {
  try { return git(repo, ...args) } catch (e) { return e.stdout ?? '' }
}

export const listFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()) : [])
