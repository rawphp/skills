// --- every round in one picture, at the opening ---
// Joined into timeline.js. Each round shows the place it changed most, first as it was and then as it is. B turns them
// all. A run opens on it when it has no start and now to show, as one without fixed views, whose rounds shot different screens.
const EVERY = { id: 'every', name: 'Every round' } // stands among the views of the opening
let every = !face
const wallViews = () => steps.map((s, i) => { const v = s.kind === 'round' && (follow ? changed[i][0] : view.hits[i] && view); return v && came(v.frames[i]) ? v : null })
const wallOn = () => every && !cur() && !timer && (follow || !run.fixed) && wallViews().some(Boolean)
// The rounds' own shots may be of any screen: only one the round took before it started counts as before.
const wasAt = (v, i) => v.own ? v.before?.[i] : beforeAt(v, i)[0]
const cuts = new Map() // step and view -> its pictures from after and before, cut out
const swept = new Set() // the ones that have shown what they were
let queue = Promise.resolve()

// As few columns as fit, so that the pictures are as large as they can be.
function layWall(n, width, height, gap) {
  let best = { cols: 1, wide: 0 }
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), wide = Math.floor(Math.min((width - gap * (cols - 1)) / cols, ((height - gap * (rows - 1)) / rows - 24) * 1.6, 420))
    if (wide > best.wide) best = { cols, wide }
  }
  return best
}
function cutsOf(i, v, wide) {
  const key = i + ' ' + v.id + ' ' + wide
  // One after the other: forty full screenshots at once would stall the page.
  if (!cuts.has(key)) cuts.set(key, queue = queue.then(async () => {
    if (!wallOn() && !listing()) return void cuts.delete(key) // somebody moved on: later, when they are back
    const frame = v.frames[i], old = wasAt(v, i), part = frame.w ? closeUp(frame, v.areas[i]) : [0, 0, 1], size = Math.round(wide * Math.min(2, devicePixelRatio))
    return Promise.all([cutOut(frame, part, size), old && old.src !== frame.src ? cutOut(old, alike(frame, old) ? part : [0, 0, 1], size).catch(() => null) : null])
  }).catch(() => null))
  return cuts.get(key)
}
// One round: the place it changed most, which shows what it was once and then what it is.
function tile(i, v, wide) {
  const stage = $('stage'), s = steps[i], box = el('span', { className: 'close' }), b = el('button', { type: 'button', value: i, title: s.title, onclick: () => { play(false); goTo(i) } }, box, el('span', { className: 'name' }, el('b', { textContent: s.n ?? '' }), wide < 150 ? null : el('strong', { textContent: plainName(s).name })))
  b.step = i
  cutsOf(i, v, wide).then((both) => {
    if (!both || !b.isConnected) return
    const [now, was] = both, old = was && el('span', { className: 'old' }, was), key = i + ' ' + v.id
    box.replaceChildren(now, ...(old ? [old] : []))
    if (old && !swept.has(key) && !stage.cut && !matchMedia('(prefers-reduced-motion:reduce)').matches) old.animate([{ clipPath: 'inset(0)' }, { clipPath: 'inset(0 100% 0 0)' }], { duration: 700, delay: 600, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' })
    swept.add(key)
  })
  return b
}
function drawWall() {
  const stage = $('stage'), list = wallViews().flatMap((v, i) => v ? [[i, v]] : []), n = list.length, gap = narrow.matches ? 6 : 14
  const cols = n > 30 ? 5 : n > 12 ? 4 : n > 4 ? 3 : 2 // on a phone, where the wall sets how tall the stage is
  $('app').style.setProperty('--tall', Math.min(1.15, Math.ceil(n / cols) * (.95 / cols / 1.6 + .08)))
  const turn = (to) => { wall.style.setProperty('--cut', to); setCut(stage, to) }
  const says = el('span', { textContent: follow ? 'Each round, at the place it changed most' : view.name + ', round by round' }), wall = el('div', { className: 'wall' })
  stage.two = false
  stage.replaceChildren(el('figure', {}, el('div', { className: 'room' }, wall), el('figcaption', {}, says, list.some(([i, v]) => wasAt(v, i)) ? swap(stage, 'Switch every round between before and after', turn) : '')))
  const room = wall.parentNode, lay = layWall(n, room.clientWidth, room.clientHeight, gap)
  wall.style.cssText = 'gap:' + gap + 'px;grid-template-columns:repeat(' + lay.cols + ',' + lay.wide + 'px)'
  wall.append(...list.map(([i, v]) => tile(i, v, lay.wide)))
  turn(0)
  markWall()
}
function markWall() {
  for (const b of $('stage').querySelectorAll('.wall button')) {
    const s = steps[b.step], what = choice(s)
    b.classList.toggle('off', what === 'drop')
    b.setAttribute('aria-label', label(s) + ': ' + s.title + (what ? what === 'drop' ? ', dropped' : ', kept' : ''))
  }
}
