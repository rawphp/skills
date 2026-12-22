// Where two screenshots differ, worked out at build time: a page opened from disk may not read pixels.
// changedAreas(chains) -> { "<old hash> <new hash>": { area, boxes: [[x, y, w, h]] } | null }
// area and boxes are shares of the picture (0 to 1). null: the two can't be compared (other width, not a plain PNG).
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { inflateSync } from 'node:zlib'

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
  const cell = Math.max(4, Math.round(b.w / COLUMNS)), cols = Math.ceil(b.w / cell), rows = Math.ceil(b.h / cell)
  const grid = new Uint8Array(cols * rows), colours = a.n < 3 || b.n < 3 ? 1 : 3
  for (let y = 0; y < b.h; y++) {
    const line = Math.floor(y / cell) * cols, from = y * b.w * b.n, old = y * a.w * a.n
    if (y >= a.h) { grid.fill(1, line, line + cols); continue } // the page grew
    if (a.n === b.n && a.px.compare(b.px, from, from + b.w * b.n, old, old + a.w * a.n) === 0) continue
    for (let x = 0; x < b.w; x++) {
      const p = old + x * a.n, q = from + x * b.n
      for (let c = 0; c < colours; c++) if (Math.abs(a.px[p + c] - b.px[q + c]) > 12) { grid[line + Math.floor(x / cell)] = 1; break }
    }
  }
  const boxes = areas(grid, cols, rows)
  const share = (v, total) => +Math.min(1, v * cell / total).toFixed(4)
  return {
    area: +(grid.reduce((n, v) => n + v, 0) / grid.length).toFixed(4),
    boxes: boxes.map(([l, t, r, d]) => { const x = share(l, b.w), y = share(t, b.h); return [x, y, +(share(r + 1, b.w) - x).toFixed(4), +(share(d + 1, b.h) - y).toFixed(4)] }),
  }
}

// Changed cells -> a few [left, top, right, bottom] boxes that never overlap, biggest first.
function areas(grid, cols, rows) {
  const boxes = [], seen = new Uint8Array(grid.length)
  for (let start = 0; start < grid.length; start++) {
    if (!grid[start] || seen[start]) continue
    const box = [cols, rows, 0, 0], todo = [start]
    seen[start] = 1
    while (todo.length) {
      const at = todo.pop(), x = at % cols, y = (at - x) / cols
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y)
      for (let v = Math.max(0, y - JOIN); v <= Math.min(rows - 1, y + JOIN); v++) for (let u = Math.max(0, x - JOIN); u <= Math.min(cols - 1, x + JOIN); u++) {
        const next = v * cols + u
        if (grid[next] && !seen[next]) { seen[next] = 1; todo.push(next) }
      }
    }
    boxes.push(box)
  }
  const size = (b) => (b[2] - b[0] + 1) * (b[3] - b[1] + 1)
  const both = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]
  const touch = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]
  for (;;) {
    let best = null, cost = Infinity
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const c = touch(boxes[i], boxes[j]) ? -1 : size(both(boxes[i], boxes[j])) - size(boxes[i]) - size(boxes[j])
      if (c < cost) { cost = c; best = [i, j] }
    }
    if (!best || (cost >= 0 && boxes.length <= MOST)) return boxes.sort((a, b) => size(b) - size(a))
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
