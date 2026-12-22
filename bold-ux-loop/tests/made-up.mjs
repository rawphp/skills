// A made-up run for the tests: a small git repo and a loop folder beside it.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'

export const script = (name) => new URL(`../scripts/${name}`, import.meta.url).pathname
export const node = (name, ...args) => spawnSync('node', [script(name), ...args], { encoding: 'utf8' })
export const page = (title, rows) => `<!doctype html><title>x</title><h1>${title}</h1>\n<!-- a -->\n<!-- b -->\n<!-- c -->\n<!-- d -->\n<p>${rows}</p>\n`

// Its commits are from long ago, as in a finished run, unless it is still going.
export function makeRun({ going = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bold-')))
  const repo = join(root, 'app'), loop = join(root, 'loop')
  mkdirSync(repo); mkdirSync(join(repo, 'docs')); mkdirSync(join(loop, 'shots'), { recursive: true })
  const then = '2026-01-05T10:00:00Z', env = going ? process.env : { ...process.env, GIT_AUTHOR_DATE: then, GIT_COMMITTER_DATE: then }
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', env }).trim()
  git('init', '-q', '-b', 'main'); git('config', 'user.email', 't@example.test'); git('config', 'user.name', 'T')
  git('remote', 'add', 'origin', 'git@github.com:acme/app.git')
  const commit = (file, text, message) => { writeFileSync(join(repo, file), text); git('add', '.'); git('commit', '-qm', message); return git('rev-parse', 'HEAD') }
  const base = commit('index.html', page('Old', 'one'), 'base')
  git('switch', '-qc', 'ux/bold-loop')
  return { root, repo, loop, git, commit, base }
}
export const data = (loop) => JSON.parse(readFileSync(join(loop, 'timeline.html'), 'utf8').match(/^const run = (.*)$/m)[1])

// A real PNG: a white w x h picture with [x, y, w, h, grey] blocks painted on it.
export function png(w, h, ...blocks) {
  const raw = Buffer.alloc((w * 3 + 1) * h, 255)
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0
  for (const [x, y, bw, bh, grey] of blocks) for (let v = y; v < Math.min(h, y + bh); v++) raw.fill(grey, v * (w * 3 + 1) + 1 + x * 3, v * (w * 3 + 1) + 1 + (x + bw) * 3)
  // Rows stored as the difference from the row above, as real screenshots are.
  for (let y = h - 1; y > 0; y--) { const at = y * (w * 3 + 1); raw[at] = 2; for (let i = 1; i <= w * 3; i++) raw[at + i] -= raw[at + i - w * 3 - 1] }
  const chunk = (type, body) => {
    const data = Buffer.concat([Buffer.from(type), body]), length = Buffer.alloc(4), sum = Buffer.alloc(4)
    length.writeUInt32BE(body.length); sum.writeUInt32BE(crc32(data))
    return Buffer.concat([length, data, sum])
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

// Blocks for png() that look like lines of text, 20 px apart: the same seed always gives the same lines.
export function lines(seed, x, y, w, count) {
  const out = []
  for (let l = 0; l < count; l++) for (let u = 0; u < w - 9;) {
    seed = (seed * 48271 + 11) % 2147483647
    const wide = 2 + seed % 5, tall = 5 + (seed >> 4) % 8
    out.push([x + u, y + l * 20 + 12 - tall, wide, tall, (seed >> 8) % 90])
    u += wide + 2 + (seed >> 6) % 3
  }
  return out
}
