// What moved between two screenshots, so that only what is new or gone counts as a change.
// Pictures here are { w, h, grey }. A move is an offset [dx, dy]: old place + offset = new place.
const NEAR = 12 // grey levels nobody can tell apart

export function greyOf({ w, h, n, px }) {
  if (n < 3) return { w, h, grey: Uint8Array.from({ length: w * h }, (_, i) => px[i * n]) }
  const grey = new Uint8Array(w * h)
  for (let i = 0, p = 0; i < grey.length; i++, p += n) grey[i] = (px[p] * 77 + px[p + 1] * 150 + px[p + 2] * 29) >> 8
  return { w, h, grey }
}

const PATCH = 12
const A = 0x01000193, B = 0x9e3779b1 | 0
const power = (base, n) => { let v = 1; while (n--) v = Math.imul(v, base); return v }

// Offsets that carry many small patches of the changed parts of `a` to the changed parts of `b`, most common first.
function offsets(a, b, grid, cell, cols) {
  const wanted = new Map(), seen = new Uint8Array(1 << 20)
  for (let at = 0; at < grid.length; at++) {
    if (!grid[at]) continue
    const cx = at % cols * cell, cy = Math.floor(at / cols) * cell
    // The busiest patch in the cell says most; a plain one could be anywhere.
    let best = 5, spot = null
    for (const oy of [0, cell >> 1]) for (const ox of [0, cell >> 1]) {
      const x = cx + ox, y = cy + oy
      if (x + PATCH > b.w || y + PATCH > b.h) continue
      let turns = 0
      for (let v = 0; v < PATCH; v++) for (let u = 1, p = (y + v) * b.w + x + 1; u < PATCH; u++, p++) if (Math.abs(b.grey[p] - b.grey[p - 1]) > NEAR || (v && Math.abs(b.grey[p] - b.grey[p - b.w]) > NEAR)) turns++
      if (turns > best) { best = turns; spot = [x, y] }
    }
    if (!spot) continue
    let hash = 0
    for (let u = 0; u < PATCH; u++) {
      let col = 0
      for (let v = 0; v < PATCH; v++) col = (Math.imul(col, A) + b.grey[(spot[1] + v) * b.w + spot[0] + u] + 1) | 0
      hash = (Math.imul(hash, B) + col) | 0
    }
    const list = wanted.get(hash)
    if (list) { if (list.length < 8) list.push(spot) } else { wanted.set(hash, [spot]); seen[hash & 0xfffff] = 1 }
  }
  const votes = new Map(), column = new Int32Array(a.w), outA = power(A, PATCH), outB = power(B, PATCH), wide = a.w * 4
  for (let y = 0; y < a.h; y++) {
    const row = y * a.w
    for (let x = 0; x < a.w; x++) {
      let v = Math.imul(column[x], A) + a.grey[row + x] + 1
      if (y >= PATCH) v -= Math.imul(a.grey[row + x - PATCH * a.w] + 1, outA)
      column[x] = v
    }
    if (y < PATCH - 1) continue
    let hash = 0
    for (let x = 0; x < a.w; x++) {
      hash = (Math.imul(hash, B) + column[x]) | 0
      if (x >= PATCH) hash = (hash - Math.imul(column[x - PATCH], outB)) | 0
      if (x < PATCH - 1 || !seen[hash & 0xfffff]) continue
      const spots = wanted.get(hash)
      if (!spots) continue
      const left = x - PATCH + 1, top = y - PATCH + 1
      if (!grid[Math.floor((top + PATCH / 2) / cell) * cols + Math.floor((left + PATCH / 2) / cell)]) continue // still there: a copy, not a move
      for (const [u, v] of spots) {
        const key = (v - top) * wide + (u - left)
        votes.set(key, (votes.get(key) ?? 0) + 1)
      }
    }
  }
  votes.delete(0)
  return [...votes].filter(([, n]) => n >= 3).sort((p, q) => q[1] - p[1]).slice(0, 60).map(([key]) => {
    const dy = Math.round(key / wide)
    return [key - dy * wide, dy]
  })
}

// -> { fresh: cells of b that are new, gone: cells of a that are gone, moves: [{ cells of b, dx, dy }] }
export function sortOut(a, b, grid, cell, cols) {
  const enough = Math.max(4, 1600 / cell ** 2), rows = grid.length / cols, moves = [], taken = new Uint8Array(grid.length)
  const same = (x, y, dx, dy) => { // is this pixel of b the one of a that the move brings here?
    const u = x - dx, v = y - dy
    return u >= 0 && v >= 0 && u < a.w && v < a.h && Math.abs(a.grey[v * a.w + u] - b.grey[y * b.w + x]) <= NEAR
  }
  // 0: does not fit the move, 1: fits but is plain, 2: fits and has something on it
  const fits = (at, dx, dy) => {
    const x0 = at % cols * cell, y0 = Math.floor(at / cols) * cell, x1 = Math.min(b.w, x0 + cell), y1 = Math.min(b.h, y0 + cell)
    let off = 0, low = 255, high = 0
    const most = cell * cell * .04
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (!same(x, y, dx, dy) && ++off > most) return 0
      const g = b.grey[y * b.w + x]
      if (g < low) low = g
      if (g > high) high = g
    }
    return x1 <= x0 || y1 <= y0 ? 0 : high - low > NEAR ? 2 : 1
  }
  for (const [dx, dy] of offsets(a, b, grid, cell, cols)) {
    const kind = new Uint8Array(grid.length)
    for (let at = 0; at < grid.length; at++) if (grid[at] && !taken[at]) kind[at] = fits(at, dx, dy)
    for (let start = 0; start < grid.length; start++) {
      if (kind[start] !== 2) continue
      const cells = [], todo = [start]
      let telling = 0
      const push = (n) => { if (kind[n]) todo.push(n) }
      while (todo.length) {
        const at = todo.pop()
        if (!kind[at]) continue
        if (kind[at] === 2) telling++
        kind[at] = 0; cells.push(at)
        const x = at % cols, y = (at - x) / cols
        for (let v = Math.max(0, y - 1); v <= Math.min(rows - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(cols - 1, x + 1); u++) push(v * cols + u)
      }
      if (telling < enough) continue // a few letters alike prove nothing
      for (const at of cells) taken[at] = 1
      moves.push({ dx, dy, cells })
    }
  }
  const fresh = left(a, b, grid, moves, 1), gone = left(b, a, grid, moves, -1)
  return { fresh, gone, moves }

  // The changed cells of `to` that neither stayed nor came along with a move, and are not just empty space left behind.
  function left(from, to, grid, moves, way) {
    const near = new Map() // cell -> the moves in it or beside it
    moves.forEach(({ dx, dy, cells }, m) => {
      for (const at of cells) {
        const x = at % cols, y = (at - x) / cols
        const x0 = way > 0 ? x : Math.floor((x * cell - dx) / cell), y0 = way > 0 ? y : Math.floor((y * cell - dy) / cell), more = way > 0 ? 1 : 2
        for (let v = Math.max(0, y0 - 1); v <= Math.min(rows - 1, y0 + more); v++) for (let u = Math.max(0, x0 - 1); u <= Math.min(cols - 1, x0 + more); u++) {
          const key = v * cols + u, set = near.get(key)
          if (set) set.add(m); else near.set(key, new Set([m]))
        }
      }
    })
    // Below a block that slid along the bottom edge lies what it pulled into view, or pushed out of it.
    const edge = new Uint8Array(grid.length)
    for (const { dx, dy, cells } of moves) {
      const off = Math.ceil((from.h + dy * way) / cell) // from this row on, the other picture has nothing to show
      if (dx || dy * way >= 0 || cells.length < 20) continue
      const columns = new Set(cells.filter((at) => Math.floor(at / cols) + (way > 0 ? 0 : Math.round(-dy / cell)) >= off - 4).map((at) => at % cols))
      for (let y = Math.max(0, off - 1); y < rows; y++) for (const x of columns) edge[y * cols + x] = 1
    }
    const out = new Uint8Array(grid.length)
    for (let at = 0; at < grid.length; at++) {
      if (!grid[at]) continue
      const x0 = at % cols * cell, y0 = Math.floor(at / cols) * cell, x1 = Math.min(to.w, x0 + cell), y1 = Math.min(to.h, y0 + cell)
      if (y0 >= to.h || edge[at]) continue
      const known = [...near.get(at) ?? []].map((m) => [moves[m].dx * way, moves[m].dy * way])
      let odd = 0, low = 255, high = 0, was = 0, wasLow = 255
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const g = to.grey[y * to.w + x], old = y < from.h ? from.grey[y * from.w + x] : -1
        if (g < low) low = g
        if (g > high) high = g
        if (old >= 0) { if (old < wasLow) wasLow = old; if (old > was) was = old }
        if (old >= 0 && Math.abs(old - g) <= NEAR) continue
        if (!known.some(([dx, dy]) => { const u = x - dx, v = y - dy; return u >= 0 && v >= 0 && u < from.w && v < from.h && Math.abs(from.grey[v * from.w + u] - g) <= NEAR })) odd++
      }
      if (odd <= Math.max(3, cell * cell * .02)) continue
      out[at] = high - low > NEAR ? 2 : was - wasLow > NEAR || y0 >= from.h ? 0 : 1
    }
    return out // 2: something new, 1: plain, another colour than before
  }
}
