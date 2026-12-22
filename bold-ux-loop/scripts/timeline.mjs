#!/usr/bin/env node
// Build the time-travel viewer for one run, old or new, finished or still going.
// Usage: timeline.mjs <loop folder> [--branch <ref>] [--base <ref>] [--repo <path>] [--done] [--send]
// --done: the run has ended, so an open page stops waiting for more rounds. Later builds of the same tip remember it.
// --send: also a zip for somebody else, with the page and its pictures and nothing else of the run.
// Writes <loop>/timeline.html, which loads its pictures from the loop folder beside it.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { changedAreas, pngSize } from './changes.mjs'
import { digest } from './notes.mjs'
import { git, listFiles, loadRun, parseArgs, tryGit } from './run.mjs'
import { TIED, findTies } from './ties.mjs'
import { zip } from './zip.mjs'

const { loop, flags } = parseArgs(process.argv.slice(2), 'usage: timeline.mjs <loop folder> [--branch <ref>] [--base <ref>] [--repo <path>] [--done] [--send]')
const run = await loadRun(loop, flags)
const { repo, steps } = run

const files = new Map() // hash -> a file with that picture
const picture = (file) => {
  const bytes = readFileSync(file), hash = createHash('sha1').update(bytes).digest('hex').slice(0, 12)
  files.set(hash, file)
  return { src: relative(loop, file).split('/').map(encodeURIComponent).join('/'), hash, ...pngSize(bytes) }
}

// --- git facts per step ---
const github = tryGit(repo, 'remote', 'get-url', 'origin')?.match(/github[^:/]*[:/]([^/]+\/[^/]+?)(?:\.git)?$/)?.[1]
// Files that are only tests or documents, by their path: src/a.test.ts, tests/x.php, AppUITests/y.swift, docs/z.md, README.
const ASIDE = /(^|\/)((e2e|__tests__|([\w-]*[-_])?(tests?|specs?|fixtures?)|\w+Tests)\/|docs?\/|(README|CHANGELOG|CLAUDE|AGENTS|LICENSE)(\.\w+)?$)|[._-](test|spec|fixture)s?\.\w+$|\wTests?\.\w+$/
const unpushed = new Set((tryGit(repo, 'rev-list', run.tip, '--not', '--remotes') ?? '').split('\n'))
for (const s of steps) {
  s.url = github && s.sha ? `https://github.com/${github}/commit/${s.sha}` : null
  s.pushed = !!s.sha && !unpushed.has(s.sha)
  if (!s.sha || s.kind === 'start') continue
  if (s.kind === 'merge') { s.mergedFiles = git(repo, 'diff', '--name-only', '--no-renames', `${s.sha}^1`, s.sha).split('\n'); continue }
  const stat = git(repo, 'diff-tree', '-r', '--no-commit-id', '--numstat', '--no-renames', s.sha).split('\n').filter(Boolean).map((l) => l.split('\t'))
  s.files = stat.map((l) => l[2])
  s.aside = s.files.length > 0 && s.files.every((f) => ASIDE.test(f)) || undefined
  s.added = stat.reduce((n, l) => n + (+l[0] || 0), 0)
  s.removed = stat.reduce((n, l) => n + (+l[1] || 0), 0)
}
steps.forEach((s, i) => {
  if (!s.files) return
  s.gone = steps.findIndex((o) => o.reverts === s.sha)
})
// What the last build worked out is reused where nothing changed.
const out = join(loop, 'timeline.html')
let last = null
try { last = JSON.parse(readFileSync(out, 'utf8').match(/^const run = (.*)$/m)[1]) } catch {}
const ended = !!flags.done || !!(last?.ended && last.tip === run.tip)
await findTies(repo, run.tip, steps, last)

// A branch made from another one after a review: the commits after that one's tip are the review carried out.
function findReview() {
  for (const from of new Set([run.branch.replace(/^origin\/|-picked$/g, ''), run.home])) {
    if (!from || from === run.branch) continue
    const fork = tryGit(repo, 'merge-base', from, run.tip) ?? tryGit(repo, 'merge-base', `origin/${from}`, run.tip)
    const at = steps.findIndex((s) => s.sha && s.sha === fork)
    if (at > 0 && steps.slice(at + 1).some((s) => s.sha)) return { from, at, sha: fork }
  }
  // The old branch may have been moved up to the new one since.
  const at = last?.review && last.branch === run.branch ? steps.findIndex((s) => s.sha === last.review.sha) : -1
  return at > 0 ? { ...last.review, at } : null
}
const review = findReview()
for (const s of steps) {
  s.answers = (s.changes ?? []).map((sha) => steps.findIndex((o) => o.sha?.startsWith(sha))).filter((i) => i > 0)
  delete s.changes
}

// --- pictures ---
const views = []
const frameDir = join(loop, 'frames')
const known = run.config?.views ?? []
const ids = new Set(known.map((v) => v.id))
if (existsSync(frameDir)) for (const s of steps) if (s.sha) for (const f of listFiles(join(frameDir, s.sha))) ids.add(f.replace(/\.png$/, ''))
for (const id of ids) {
  const frames = steps.map((s) => {
    const file = s.sha && join(frameDir, s.sha, `${id}.png`)
    return file && existsSync(file) ? picture(file) : null
  })
  if (frames.some(Boolean)) views.push({ id, name: known.find((v) => v.id === id)?.name ?? id, frames })
}

// The rounds' own shots: shots/round-NN-<label>.<ext>
const shots = new Map()
const shotDir = join(loop, 'shots')
for (const f of listFiles(shotDir).sort()) {
  const m = f.match(/^round-?0*(\d+)[-_](.+)\.(png|jpe?g|webp|mp4|webm)$/i)
  if (!m) continue
  const list = shots.get(+m[1]) ?? shots.set(+m[1], []).get(+m[1])
  list.push({ label: m[2], video: /mp4|webm/i.test(m[3]), at: statSync(join(shotDir, f)).mtimeMs, ...picture(join(shotDir, f)) })
}
const side = /before|walk|start|seed|error|empty/i
const variant = /dark|light|phone|390|mobile|large|xxxl/i
const hero = (list) => {
  const stills = list.filter((s) => !s.video)
  const done = stills.filter((s) => !side.test(s.label))
  const plain = done.filter((s) => !variant.test(s.label))
  return ['after', 'final', 'end'].map((l) => done.find((s) => s.label === l)).find(Boolean)
    ?? [...(plain.length ? plain : done.length ? done : stills)].sort((a, b) => b.at - a.at)[0] ?? null
}
const before = (list) => list.find((s) => s.label === 'before') ?? list.find((s) => /^(before|start|walk)/.test(s.label) && !s.video) ?? null
const strip = (s) => s && { src: s.src, hash: s.hash, w: s.w, h: s.h }
// Each round's shots for the page, the most telling first: `after-phone` with `before-phone`, or `phone` with `before-phone`, are one.
const plain = (label) => label === 'after' ? 'Main' : (label.replace(/^after-(?=.)/, '').replace(/-after$/, '') || label).replace(/^./, (c) => c.toUpperCase()).replaceAll('-', ' ')
const pairOf = (list, s) => {
  const what = s.label.replace(/^after(-|$)/, '').replace(/-after$/, '')
  return list.find((o) => !o.video && o !== s && (what ? [`before-${what}`, `${what}-before`] : ['before']).includes(o.label)) ?? null
}
for (const s of steps) {
  const list = shots.get(s.round?.n) ?? [], lead = hero(list)
  const pairs = new Map(list.filter((p) => !p.video).map((p) => [p, p === lead ? before(list.filter((o) => o !== p)) : pairOf(list, p)]))
  const olds = new Set(pairs.values()), rank = (p) => p === lead ? 0 : p.video ? 3 : side.test(p.label) ? 4 : variant.test(p.label) ? 2 : 1
  const says = (p) => s.round.told[p.label.toLowerCase()]
  s.shots = list.filter((p) => !olds.has(p)).sort((a, b) => rank(a) - rank(b) || !!pairs.get(b) - !!pairs.get(a))
    .map((p) => ({ ...strip(p), name: plain(p.label), video: p.video || undefined, says: says(p), old: pairs.get(p) ? { ...strip(pairs.get(p)), says: says(pairs.get(p)) } : undefined }))
}

const fixed = views.length > 0
if (shots.size) {
  const own = {
    id: 'rounds', name: fixed ? "Each round's own shots" : 'Every round', own: true,
    frames: steps.map((s, i) => {
      if (s.round) return strip(hero(shots.get(s.round.n) ?? []))
      return i === 0 ? strip(before(shots.get(Math.min(...shots.keys())))) : null
    }),
    before: steps.map((s) => (s.round ? strip(before(shots.get(s.round.n) ?? [])) : null)),
  }
  views.push(own)
  // A run from before fixed views: labels most rounds used are the closest thing to one.
  if (!fixed) {
    const labels = new Map()
    for (const list of shots.values()) for (const s of list) if (!s.video && !side.test(s.label)) labels.set(s.label, (labels.get(s.label) ?? 0) + 1)
    for (const [label, count] of labels) {
      if (count < 3 || count < shots.size / 3) continue
      const frames = steps.map((s) => strip((shots.get(s.round?.n) ?? []).find((x) => x.label === label)) ?? null)
      if (frames.every((f, i) => !f || f.src === own.frames[i]?.src)) continue
      views.push({ id: `label-${label}`, name: label[0].toUpperCase() + label.slice(1).replaceAll('-', ' '), own: true, frames })
    }
  }
}

// --- where each picture changed --- (answers from the last build are reused: only new pictures cost time)
const COMPARED = 4 // raise it when changes.mjs gives different answers
const chain = (list) => list.filter(Boolean).map(({ hash }) => ({ hash, file: files.get(hash) }))
// A fixed view is also compared from the start, or from before the review, to now, for the page's opening.
const ends = (list) => { const was = list.slice(0, (review?.at ?? 0) + 1).findLast(Boolean); return was ? [was, list.findLast(Boolean)] : [] }
const pairs = steps.flatMap((s) => s.shots.filter((p) => p.old).map((p) => chain([p.old, p])))
const changes = await changedAreas([...pairs, ...views.flatMap((v) => (v.before ? v.frames.map((f, i) => chain([v.before[i], f])) : v.own ? [] : [chain(v.frames), chain(ends(v.frames))]))],
  last?.compared === COMPARED ? last.changes : {})

const data = {
  title: run.title, loop, branch: run.branch, review, ended, github: github ?? null, fixed, views, compared: COMPARED, changes, tied: TIED, tip: run.tip, built: new Date().toISOString(),
  dropScript: join(dirname(fileURLToPath(import.meta.url)), 'drop.mjs'),
  steps: steps.map(({ round, files, mergedFiles, merge, ...s }) => ({
    ...s, n: round?.n ?? null, title: round?.title ?? s.subject, screens: round?.screens ?? '', what: round?.what ?? '', notes: digest(round?.what ?? s.body ?? ''), loose: round?.loose ?? '',
    fileCount: files?.length ?? 0,
  })),
}
// A page that is open finds out from a small file beside it that there is a newer one.
data.mark = createHash('sha1').update(JSON.stringify([data.branch, ended, data.steps.map(({ url, pushed, ...s }) => s), views])).digest('hex').slice(0, 12)
const latest = { mark: data.mark, branch: data.branch, review: !!review, ended, steps: data.steps.filter((s) => s.sha && (s.kind === 'round' || s.kind === 'extra')).map((s) => [s.sha, s.kind === 'round' ? `Round ${s.n}` : '', s.title]) }
const asset = (name) => readFileSync(new URL(`../assets/timeline${name}`, import.meta.url), 'utf8')
const template = asset('.html').replace('/*CSS*/', () => asset('.css')).replace('/*JS*/', () => asset('.js')).replace('/*RETURN*/', () => asset('-return.js')).replace('/*REVIEW*/', () => asset('-review.js')).replace('/*SAY*/', () => asset('-say.js')).replace('/*LOST*/', () => asset('-lost.js')).replace('/*SENT*/', () => asset('-sent.js')).replace('/*PICK*/', () => asset('-pick.js')).replace('/*COST*/', () => asset('-cost.js')).replace('/*OPENING*/', () => asset('-opening.js')).replace('/*LIVE*/', () => asset('-live.js')).replace('/*FOLLOW*/', () => asset('-follow.js')).replace('/*STRIP*/', () => asset('-strip.js')).replace('/*SET*/', () => asset('-set.js')).replace('/*REST*/', () => asset('-rest.js')).replace('/*FIRST*/', () => asset('-first.js')).replace('/*WALL*/', () => asset('-wall.js')).replace('/*ZOOM*/', () => asset('-zoom.js')).replace('/*LAND*/', () => asset('-land.js')).replace('/*KEYS*/', () => asset('-keys.js'))
const fill = (data) => template.replace('/*DATA*/null', () => JSON.stringify(data).replace(/</g, '\\u003c'))
writeFileSync(out, fill(data))
writeFileSync(join(loop, 'timeline-latest.js'), `timelineLatest(${JSON.stringify(latest)})\n`)

const uncaptured = fixed ? steps.filter((s) => s.sha && !existsSync(join(frameDir, s.sha))) : []
console.log(`${out}\n${steps.length - 1} steps after the start, ${views.length} views${fixed ? '' : ' (no fixed views in this run: using the rounds\' own shots)'}`)
if (!review && tryGit(repo, 'rev-parse', '--verify', `refs/heads/${run.branch}-picked`)) console.log(`NOTE a review of this run was carried out: to show it, add --branch ${run.branch}-picked`)
if (uncaptured.length) console.log(`WARN no frames for ${uncaptured.length} steps: ${uncaptured.map((s) => s.sha.slice(0, 9)).join(' ')}`)
if (!views.length) { console.log('FAIL no pictures found'); process.exit(1) }

// --- a copy to send --- what the owner's machine and merges are about stays here
if (flags.send) {
  // "Bold UX loop log: Corner Shop (branch ux/bold-loop)" -> "Corner Shop"
  const name = run.title.replace(/\(?\bbranch [^)]*\)?/i, '').replace(/\bbold[- ]ux[- ]loop( log)?\b/i, '').replace(/^[\s:;,()-]+|[\s:;,()-]+$/g, '') || 'the app'
  const folder = name.toLowerCase().replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '') || 'changes'
  // A screen that stays the same for ten steps goes along once.
  const first = new Map(), once = (f) => f && { ...f, src: first.get(f.hash) ?? first.set(f.hash, f.src).get(f.hash) }
  const sent = { ...data, sent: true, title: name, loop: `sent-${createHash('sha1').update(loop).digest('hex').slice(0, 12)}`, dropScript: '', review: null, ended: true,
    views: views.map((v) => v.own ? v : { ...v, frames: v.frames.map(once) }), steps: data.steps.map((s) => ({ ...s, clash: [], blockers: [], along: [], places: 0 })) }
  const srcs = new Set([...sent.views.flatMap((v) => [...v.frames, ...(v.before ?? [])]), ...sent.steps.flatMap((s) => s.shots.flatMap((p) => [p, p.old]))].filter(Boolean).map((f) => decodeURIComponent(f.src)))
  const bytes = zip([['Open this page.html', Buffer.from(fill(sent))], ...[...srcs].map((src) => [src, readFileSync(join(loop, src))])].map(([path, body]) => [`${folder}/${path}`, body]))
  writeFileSync(join(loop, `${folder}.zip`), bytes)
  console.log(`${join(loop, `${folder}.zip`)}\nTO SEND ${Math.ceil(bytes.length / 1e6)} MB, ${srcs.size} pictures${bytes.length > 2e7 ? ': too big for most mail, so send a link to it' : ''}`)
}
