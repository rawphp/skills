// Where two screenshots differ, worked out at build time: a page opened from disk may not read pixels.
// changedAreas(chains) -> { "<old hash> <new hash>": { area, boxes, gone, was, moved } | null }
// boxes: places in the new picture with something new or changed. gone: places in the old one whose content was taken
// away; was: places in the old one whose content was changed. moved: blocks that only went somewhere else (moves.mjs).
// All are shares of the picture (0 to 1). null: the two can't be compared (other width, not a plain PNG).
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { inflateSync } from 'node:zlib'
import { greyOf, sortOut } from './moves.mjs'

const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 }
const COLUMNS = 96 // cells across a picture
const JOIN = 2 // changed cells this close belong to one area
const MOST = 6 // more outlines than this say nothing

export function pngSize(bytes) {
  return bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47 ? { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) } : null
}

export function decode(bytes) {
  const size = pngSize(bytes), n = CHANNELS[bytes[25]]
  if (!size || bytes[24] !== 8 || !n || bytes[28]) return null
  const parts = []
  for (let at = 8; at + 8 <= bytes.length;) {
    const length = bytes.readUInt32BE(at)
    if (bytes.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(bytes.subarray(at + 8, at + 8 + length))
    at += length + 12
  }
  const { w, h } = size, row = w * n, raw = inflateSync(Buffer.concat(parts)), px = Buffer.allocUnsafe(row * h)
  for (let y = 0; y < h; y++) {
    const from = y * (row + 1) + 1, kind = raw[from - 1], to = y * row, up = to - row
    raw.copy(px, to, from, from + row)
    if (kind === 1) for (let i = to + n; i < to + row; i++) px[i] += px[i - n]
    else if (kind === 2 && y) for (let i = to; i < to + row; i++) px[i] += px[i - row]
    else if (kind >= 3) for (let i = 0; i < row; i++) {
      const a = i >= n ? px[to + i - n] : 0, b = y ? px[up + i] : 0
      if (kind === 3) { px[to + i] += (a + b) >> 1; continue }
      const c = i >= n && y ? px[up + i - n] : 0
      const da = Math.abs(b - c), db = Math.abs(a - c), dc = Math.abs(a + b - 2 * c)
      px[to + i] += da <= db && da <= dc ? a : db <= dc ? b : c
    }
  }
  return { w, h, n, px }
}

export function compare(a, b) {
  if (!a || !b || a.w !== b.w) return null
  const cell = Math.max(4, Math.round(b.w / COLUMNS)), cols = Math.ceil(b.w / cell), rows = Math.ceil(Math.max(a.h, b.h) / cell)
  const grid = new Uint8Array(cols * rows), colours = a.n < 3 || b.n < 3 ? 1 : 3
  for (let y = 0; y < Math.max(a.h, b.h); y++) {
    const line = Math.floor(y / cell) * cols, from = y * b.w * b.n, old = y * a.w * a.n
    if (y >= a.h || y >= b.h) { grid.fill(1, line, line + cols); continue } // the page grew or shrank
    if (a.n === b.n && a.px.compare(b.px, from, from + b.w * b.n, old, old + a.w * a.n) === 0) continue
    for (let x = 0; x < b.w; x++) {
      const p = old + x * a.n, q = from + x * b.n
      for (let c = 0; c < colours; c++) if (Math.abs(a.px[p + c] - b.px[q + c]) > 12) { grid[line + Math.floor(x / cell)] = 1; break }
    }
  }
  if (!grid.includes(1)) return { area: 0, boxes: [], gone: [], was: [], moved: [] }
  const { fresh, gone, moves } = sortOut(greyOf(a), greyOf(b), grid, cell, cols)
  const short = (v) => +v.toFixed(4)
  const share = ([l, t, r, d], { w, h }) => { const x = short(l * cell / w), y = short(t * cell / h); return [x, y, short(Math.min(1, (r + 1) * cell / w) - x), short(Math.min(1, (d + 1) * cell / h) - y)] }
  // Plain cells are only new when nothing went from there: an empty spot is what a gone thing leaves behind.
  const has = (list, cells) => cells.some((at) => list[at] === 2)
  let news = areas(fresh, cols, rows, (cells) => has(fresh, cells) || !has(gone, cells))
  const olds = areas(gone, cols, rows, (cells) => has(gone, cells)).filter((p) => size(p) > 6 || !news.length || size(p) > size(news[0]) * .02)
  // Every difference is plain, or in colour alone.
  if (!news.length && !olds.length && !moves.length) news = areas(grid, cols, rows)
  // Old content whose place, or the place it would have moved to, now holds something new was changed, not taken away.
  const shifts = [0, ...new Set(moves.filter((m) => !m.dx).map((m) => m.dy / cell))]
  const overlap = (p, q, dy) => Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0]) + 1) * Math.max(0, Math.min(p[3] + dy, q[3]) - Math.max(p[1] + dy, q[1]) + 1)
  const replaced = (p) => shifts.some((dy) => news.reduce((n, q) => n + overlap(p, q, dy), 0) > size(p) * .3)
  const inside = (at) => { const x = at % cols, y = (at - x) / cols; return news.some(([l, t, r, d]) => x >= l && x <= r && y >= t && y <= d) }
  return {
    area: short(grid.reduce((n, _, at) => n + (gone[at] === 2 || (fresh[at] && inside(at))), 0) / grid.length),
    boxes: news.map((box) => share(box, b)),
    gone: olds.filter((box) => !replaced(box)).map((box) => share(box, a)),
    was: olds.filter(replaced).map((box) => share(box, a)),
    // The biggest blocks that moved, as [x, y, w, h, dx, dy] in the new picture.
    moved: moves.sort((p, q) => q.cells.length - p.cells.length).slice(0, 24).map(({ dx, dy, cells }) => {
      const xs = cells.map((at) => at % cols), ys = cells.map((at) => Math.floor(at / cols))
      return [...share([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], b), short(dx / b.w), short(dy / b.h)]
    }),
  }
}

const size = (b) => (b[2] - b[0] + 1) * (b[3] - b[1] + 1)

// Changed cells -> a few [left, top, right, bottom] boxes that never overlap, biggest first.
function areas(grid, cols, rows, keep = () => true) {
  const boxes = [], seen = new Uint8Array(grid.length)
  for (let start = 0; start < grid.length; start++) {
    if (!grid[start] || seen[start]) continue
    const box = [cols, rows, 0, 0], todo = [start], cells = []
    seen[start] = 1
    while (todo.length) {
      const at = todo.pop(), x = at % cols, y = (at - x) / cols
      cells.push(at)
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y)
      for (let v = Math.max(0, y - JOIN); v <= Math.min(rows - 1, y + JOIN); v++) for (let u = Math.max(0, x - JOIN); u <= Math.min(cols - 1, x + JOIN); u++) {
        const next = v * cols + u
        if (grid[next] && !seen[next]) { seen[next] = 1; todo.push(next) }
      }
    }
    if (keep(cells)) boxes.push(box)
  }
  const both = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]
  const touch = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]
  for (;;) {
    let best = null, cost = Infinity
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const c = touch(boxes[i], boxes[j]) ? -1 : size(both(boxes[i], boxes[j])) - size(boxes[i]) - size(boxes[j])
      if (c < cost) { cost = c; best = [i, j] }
    }
    if (!best || (cost >= 0 && boxes.length <= MOST)) {
      boxes.sort((a, b) => size(b) - size(a)) // beside a big change, a stray corner or line is only noise
      return boxes.filter((b) => size(b) > 6 || size(b) > size(boxes[0]) * .02)
    }
    // Joining far-off specks would outline what lies between them, so the smallest one goes instead.
    const least = boxes.reduce((m, b, i) => (size(b) < size(boxes[m]) ? i : m), 0)
    if (cost > size(boxes[least]) * 4) { boxes.splice(least, 1); continue }
    const [j] = boxes.splice(best[1], 1)
    boxes[best[0]] = both(boxes[best[0]], j)
  }
}

// chains: lists of { file, hash }, each picture compared with the one before it. `known` holds earlier answers.
export async function changedAreas(chains, known = {}) {
  const out = {}, todo = []
  for (const chain of chains) {
    let part = []
    for (let i = 1; i < chain.length; i++) {
      const [a, b] = [chain[i - 1], chain[i]], key = `${a.hash} ${b.hash}`
      if (key in out || a.hash === b.hash) continue
      out[key] = known[key] ?? null
      if (key in known) continue
      if (part.at(-1) !== a || part.length > 5) todo.push(part = [a])
      part.push(b)
    }
  }
  const crew = Math.min(todo.length, 8, Math.max(1, availableParallelism() - 1))
  await Promise.all(Array.from({ length: crew }, () => new Promise((done, failed) => {
    const w = new Worker(new URL(import.meta.url))
    const next = () => { const part = todo.shift(); if (part) w.postMessage(part); else { w.terminate(); done() } }
    w.on('message', (found) => { Object.assign(out, found); next() }).on('error', failed)
    next()
  })))
  return out
}

if (!isMainThread) parentPort?.on('message', (part) => {
  const found = {}
  let last = null
  part.forEach(({ file, hash }, i) => {
    let now = null
    try { now = decode(readFileSync(file)) } catch {} // a broken picture has no areas; it still shows as changed
    if (i) found[`${part[i - 1].hash} ${hash}`] = compare(last, now)
    last = now
  })
  parentPort.postMessage(found)
})
