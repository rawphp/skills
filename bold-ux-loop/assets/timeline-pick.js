// --- which picture tells what a step changed ---
// Joined into timeline.js. Works out, for every view and step: the picture on screen, what changed in it, and whether
// that was the step's own work or live content (a clock, a terminal that keeps printing). Then ranks the views per step.

// Whether two pictures differ in a way somebody can see: something new, gone or moved.
const any = (found) => found.boxes.length + found.gone.length + found.moved.length > 0

// Per view: which step's picture is on screen at each step, and which steps changed it. A picture that only
// differs in ways nobody can see (no areas) is not a change.
for (const v of run.views) {
  let last = -1, seen = -1 // the picture on screen, and the newest one taken
  v.at = []; v.prev = []; v.areas = []; v.gap = []; v.live = []
  v.hits = v.frames.map((f, i) => {
    let hit = false
    if (f) {
      const old = v.before?.[i] ?? v.frames[seen]
      const found = old && run.changes[old.hash + ' ' + f.hash]
      hit = last < 0 || (f.hash !== v.frames[seen].hash && !(found && !v.own && !any(found)))
      v.prev[i] = last
      v.areas[i] = !v.own || v.before?.[i] ? found ?? null : null
      v.gap[i] = seen >= 0 && steps.slice(seen + 1, i).some((s) => s.kind === 'round')
      if (hit) last = i
      seen = i
    }
    v.at[i] = last
    return hit
  })
}

// Whether the step's own words name a view: every word of its name that means something is there.
const words = (text) => (text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).map((w) => w.length > 3 ? w.replace(/s$/, '') : w)
const SMALL = new Set('a an the of at to in on and or by with for is it view page screen'.split(' '))
const spoken = steps.map((s) => new Set(words(s.title + ' ' + (s.screens || s.what))))
const named = (name, i) => { const list = words(name).filter((w) => !SMALL.has(w)); return list.length > 0 && list.every((w) => spoken[i].has(w)) }

// Live content changes whatever the step was about, so only the steps that do not name the view count as proof.
const LIVE = 'Only live content changed, such as a clock or a terminal'
for (const v of run.views) if (!v.own) settle(v)
function settle(v) {
  const about = (i) => named(v.name.split(',')[0], i) // "Home, dark" is about Home
  const places = v.areas.map((a) => a ? [...a.boxes, ...a.gone, ...a.was] : [])
  const taken = v.frames.flatMap((f, i) => f && v.prev[i] >= 0 && !about(i) ? [i] : [])
  if (taken.length < 4) return // too few to tell a habit from work
  const sizes = taken.map((i) => v.areas[i]?.area ?? (v.hits[i] ? 1 : 0)).sort((a, b) => a - b), usual = sizes[sizes.length >> 1]
  const restless = usual < .05 && sizes.filter((n) => n > 0).length >= sizes.length * .75
  // How much of a place changed at step j, give or take one cell.
  const again = ([x, y, w, h], j) => places[j].reduce((sum, [l, t, r, b]) => sum + Math.max(0, Math.min(x + w, l + r + .01) - Math.max(x, l - .01)) * Math.max(0, Math.min(y + h, t + b + .01) - Math.max(y, t - .01)), 0) / (w * h)
  const habit = (at) => taken.filter((j) => again(at, j) > .5).length > taken.length / 2
  const once = (at, i) => !places.some((_, j) => j !== i && again(at, j) > .2)
  v.areas = v.areas.map((found, i) => {
    if (!found || !v.hits[i] || !any(found)) return found
    // Where a view never rests, a change of the usual size counts only in a place that no other step touched.
    const own = restless && !about(i) && found.area < usual * 3 ? (at) => once(at, i) : (at) => !habit(at)
    const boxes = found.boxes.filter(own), gone = found.gone.filter(own), was = found.was.filter(own)
    const sum = (list) => list.reduce((n, [, , w, h]) => n + w * h, 0), before = sum(found.boxes) + sum(found.gone)
    if (boxes.length + gone.length) return { ...found, boxes, gone, was, area: found.area * (sum(boxes) + sum(gone)) / before }
    v.live[i] = before > 0 && !about(i)
    return found
  })
}
const liveAt = (i) => run.views.some((v) => v.live[i])

// What changed at each step, most telling first. A fixed view wins over a round's own shot, unless hardly anything
// moved in the fixed ones or rounds before this one went unshot. Then the round's own shot shows it better.
const changed = steps.map((s, i) => {
  if (!i) return []
  const size = (v) => v.areas[i]?.area ?? 1
  const own = run.views.filter((v) => v.own && v.hits[i]), all = run.views.filter((v) => !v.own && v.hits[i])
  // A view first shot after the others has nothing to compare with. When the step names it, the step made that screen.
  const first = all.filter((v) => v.prev[i] < 0), fixed = all.filter((v) => !first.includes(v) && !v.live[i])
  const added = run.views.some((v) => !v.own && v.frames.slice(0, i).some(Boolean)) ? first : []
  const made = added.filter((v) => named(v.name, i))
  const most = Math.max(0, ...fixed.map(size))
  // Views are listed in order of importance, so the first with about the biggest change leads.
  const lead = fixed.find((v) => size(v) >= most / 2)
  const rest = fixed.filter((v) => v !== lead).sort((a, b) => size(b) - size(a))
  const list = lead ? [lead, ...rest] : [], little = most < .004
  const out = new Set([...made, ...(little || lead.gap[i] ? [...own, ...(little && s.kind === 'round' ? added : []), ...list] : [...list, ...own]), ...first])
  // A round with nothing else to show still shows its live content, and says so. Other commits then changed nothing.
  return out.size || s.kind !== 'round' ? [...out] : all.filter((v) => v.live[i])
})
const leads = []
steps.forEach((_, i) => leads.push(changed[i][0] ?? leads[i - 1] ?? run.views[0]))
