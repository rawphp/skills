{
const run = /*DATA*/null
const $ = (id) => document.getElementById(id)
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e }
const STEP = 170 // px of scroll per step: one wheel notch or a short swipe
const KEY = 'bold-ux-loop:' + run.loop + ':' + run.branch
const steps = run.steps

let dropped = new Set()
try { dropped = new Set(JSON.parse(localStorage.getItem(KEY)) ?? []) } catch {}
const canDrop = (s) => !!s.sha && (s.kind === 'round' || s.kind === 'extra') && s.gone < 0
dropped = new Set([...dropped].filter((sha) => steps.some((s) => s.sha === sha && canDrop(s))))

const label = (s) => s.kind === 'start' ? 'Start' : s.kind === 'round' ? 'Round ' + s.n : s.kind === 'merge' ? 'Merge' : s.kind === 'revert' ? 'Taken out' : 'Extra commit'

// Whether two pictures differ in a way somebody can see: something new, gone or moved.
const any = (found) => found.boxes.length + found.gone.length + found.moved.length > 0

// Per view: which step's picture is on screen at each step, and which steps changed it. A picture that only
// differs in ways nobody can see (no areas) is not a change.
for (const v of run.views) {
  let last = -1, seen = -1 // the picture on screen, and the newest one taken
  v.at = []; v.prev = []; v.areas = []; v.gap = []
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
// What changed at each step, most telling first. A fixed view wins over a round's own shot, unless hardly anything
// moved in the fixed ones or rounds before this one went unshot. Then the round's own shot shows it better.
const changed = steps.map((s, i) => {
  if (!i) return []
  const size = (v) => v.areas[i]?.area ?? 1
  const own = run.views.filter((v) => v.own && v.hits[i]), fixed = run.views.filter((v) => !v.own && v.hits[i])
  const most = Math.max(0, ...fixed.map(size))
  // Views are listed in order of importance, so the first with about the biggest change leads.
  const lead = fixed.find((v) => size(v) >= most / 2)
  const rest = fixed.filter((v) => v !== lead).sort((a, b) => size(b) - size(a))
  const list = lead ? [lead, ...rest] : []
  return most < .004 || lead.gap[i] ? [...own, ...list] : [...list, ...own]
})
const leads = []
steps.forEach((_, i) => leads.push(changed[i][0] ?? leads[i - 1] ?? run.views[0]))

let follow = true // show the view each step changed most; picking a view stays on that one
let view = run.views[0]
const viewAt = (i) => follow ? leads[i] : view
const hitAt = (i) => follow ? changed[i].length > 0 : view.hits[i]
let order = steps.map((_, i) => i)
let pos = 0
let timer = null
const cur = () => order[pos]

// Decoded pictures are kept, so a swap is instant and the eye catches the change.
const cache = new Map()
const image = (src) => {
  if (!cache.has(src)) { const i = new Image(); i.src = src; i.alt = ''; i.draggable = false; cache.set(src, i) }
  return cache.get(src)
}

// Most of it changed: outlines would only be in the way.
const spread = (found) => !found || found.area > .5 || found.boxes.some(([, , w, h]) => w * h > .5)
// The place that tells most about a change, and whether it is one in the old picture, where something was taken away.
function mainPlace(found) {
  const size = (b) => b ? b[2] * b[3] : 0, now = found?.boxes[0], old = found?.gone[0]
  return size(old) > size(now) * 2 ? { at: old, gone: true } : { at: now ?? found?.moved[0] }
}
// Outlines over a picture: "new" ones belong to the new picture, "past" ones to the old, "slid" is for a step that only moved things.
function outline(kind, places, height) {
  const marks = el('span', { className: 'areas ' + kind }), hole = ([x, y, w, h]) => 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + -w + 'z'
  marks.style.height = height
  if (kind === 'new') marks.innerHTML = '<svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path fill="#777" fill-rule="evenodd" d="M0 0h1v1h-1z' + places.map(hole).join('') + '"/></svg>'
  for (const at of places) {
    const i = el('i')
    ;['left', 'top', 'width', 'height'].forEach((k, n) => { i.style[k] = at[n] * 100 + '%' })
    marks.append(i)
  }
  return marks
}
// A picture with outlines: on the new one what is new, on the old one what was changed or taken away. What only moved has none.
function shot(frame, found, img, old, past) {
  if (!frame.w) return img
  const box = el('span', { className: 'shot' }, img), tall = old ? Math.max(frame.h, old.h * frame.w / old.w) : frame.h
  box.style.setProperty('--w', frame.w); box.style.setProperty('--h', tall)
  if (old) box.append(el('span', { className: 'old' }, el('img', { src: old.src, alt: '', draggable: false })))
  if (spread(found)) return box
  const { boxes, gone, was, moved } = found, height = (h) => h / tall * 100 + '%'
  if (!past && boxes.length) box.append(outline('new', boxes, height(frame.h)))
  if (!past && !boxes.length && !gone.length) box.append(outline('slid', moved.slice(0, 6), height(frame.h)))
  if (old || past) box.append(outline('past', [...gone, ...was], height((old ?? frame).h * (old ? frame.w / old.w : 1))))
  if (old && old.w === frame.w) { box.moves = moved; box.now = frame }
  return box
}
// Flipping: what only moved glides from its old place to its new one, while the rest fades from one picture to the other.
function glide(root, to) {
  const box = root.querySelector('.shot'), old = box?.querySelector('.old')
  box?.querySelector('.glide')?.remove()
  box?.classList.remove('gliding')
  old?.getAnimations().forEach((a) => a.cancel())
  if (!box?.moves?.length || matchMedia('(prefers-reduced-motion:reduce)').matches) return
  const time = { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)', direction: to ? 'reverse' : 'normal' }
  const layer = el('span', { className: 'glide' })
  layer.style.height = box.now.h / parseFloat(box.style.getPropertyValue('--h')) * 100 + '%'
  old.animate([{ clipPath: 'inset(0)', opacity: 1 }, { clipPath: 'inset(0)', opacity: 0 }], time).onfinish = () => { layer.remove(); box.classList.remove('gliding') }
  box.classList.add('gliding')
  for (const [x, y, w, h, dx, dy] of box.moves) {
    const piece = el('span')
    piece.style.cssText = 'left:' + x * 100 + '%;top:' + y * 100 + '%;width:' + w * 100 + '%;height:' + h * 100 + '%;background:url("' + box.now.src + '") ' + (w < 1 ? x / (1 - w) * 100 : 0) + '% ' + (h < 1 ? y / (1 - h) * 100 : 0) + '%/' + 100 / w + '% ' + 100 / h + '%'
    piece.animate([{ transform: 'translate(' + -dx / w * 100 + '%,' + -dy / h * 100 + '%)' }, { transform: 'none' }], time)
    layer.append(piece)
  }
  old.after(layer)
}
function figure(frame, found, alt, old, past, ...caption) {
  const img = image(frame.src)
  img.alt = alt
  const b = el('button', { className: 'pic', title: 'Open full size' })
  b.onclick = () => zoom(frame.src, false, frame, found, old, past)
  // The button lies inside the picture's box, so the divider can sit beside it.
  const box = shot(frame, found, img, old, past)
  if (box === img) b.append(img)
  else { b.append(...box.childNodes); box.append(b) }
  return el('figure', {}, el('div', { className: 'room' }, box === img ? b : box), el('figcaption', {}, ...caption))
}

// --- before and after in the same place ---
const alike = (a, b) => { const r = a.h / a.w / (b.h / b.w); return r > .66 && r < 1.5 } // false when a size is unknown
// Two pictures side by side only when that hardly costs any size, as with phone screens in a wide window.
const roomForTwo = (a) => {
  const w = $('stage').clientWidth - 32, h = $('stage').clientHeight - 90
  return Math.min((w - 16) / 2 / a.w, h / a.h, 1) > .9 * Math.min(w / a.w, h / a.h, 1)
}
function setCut(root, to) {
  root.cut = to
  root.querySelector('.shot:has(.old)')?.style.setProperty('--cut', to)
  for (const b of root.querySelectorAll('.swap button')) b.setAttribute('aria-pressed', (b.value === 'before') === (to === 1))
  root.querySelector('.divider')?.setAttribute('aria-valuenow', Math.round(to * 100))
}
function swap(root, title, turn) {
  const b = (value, textContent) => { const e = el('button', { type: 'button', value, textContent, title: title + ' (B)' }); e.onclick = () => turn(value === 'before' ? 1 : 0); return e }
  const group = el('span', { className: 'swap' }, b('before', 'Before'), b('after', 'After'))
  group.setAttribute('role', 'group')
  root.turn = turn
  return group
}
function divide(fig, left, right, name) {
  const stage = $('stage'), box = fig.querySelector('.shot'), bar = el('span', { className: 'divider', tabIndex: 0 }, el('span', {}, el('span', { textContent: left }), '↔', el('span', { textContent: right })))
  for (const [k, v] of Object.entries({ role: 'slider', 'aria-label': name + '. Divider between before and after', 'aria-valuemin': 0, 'aria-valuemax': 100 })) bar.setAttribute(k, v)
  bar.onkeydown = (e) => {
    const go = { ArrowRight: .05, ArrowUp: .05, ArrowLeft: -.05, ArrowDown: -.05, Home: -1, End: 1 }[e.key]
    if (!go || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault(); e.stopPropagation()
    setCut(stage, Math.max(0, Math.min(1, stage.cut + go)))
  }
  let from = null, moved = false
  box.classList.add('divided')
  box.append(bar)
  box.onpointerdown = (e) => { if (e.isPrimary && !e.button) { from = e.clientX; moved = false } }
  box.onpointermove = (e) => {
    if (from === null || (!moved && Math.abs(e.clientX - from) < 4)) return
    if (!moved) { moved = true; box.setPointerCapture(e.pointerId) }
    const r = box.getBoundingClientRect()
    setCut(stage, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)))
  }
  box.onpointerup = box.onpointercancel = () => { from = null }
  box.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); moved = false } }, true)
  stage.turn = (to) => setCut(stage, to)
}

function nextChanged() {
  const list = changed[cur()]
  view = list[(list.indexOf(view) + 1) % list.length]
  drawStage(); drawViews()
  ;($('more') ?? $('stage').querySelector('.pic')).focus()
}

// The picture to hold beside the one taken at step i, and what to call it.
function beforeAt(v, i) {
  const own = v.before?.[i], p = v.prev[i]
  return own ? [own, 'Before ' + label(steps[i]).toLowerCase()] : p >= 0 ? [v.frames[p], 'Before: ' + label(steps[p]).toLowerCase()] : [null]
}

// In words, for the caption: new or changed, gone, or only moved.
function sayChange(found) {
  const n = found.boxes.length, g = found.gone.length, places = (k) => k + (k === 1 ? ' place' : ' places')
  if (spread(found)) return 'Most of it changed'
  if (!n && !g) return 'Nothing new here, things only moved'
  return (n ? 'New or changed in ' + places(n) + (g ? ', gone from ' + g : '') : 'Taken away from ' + places(g)) + (found.moved.reduce((sum, [, , w, h]) => sum + w * h, 0) > .02 ? '. The rest only moved' : '')
}

function drawStage(flipped = 0) {
  const i = cur(), shown = view.at[i], stage = $('stage'), others = changed[i].filter((v) => v !== view)
  let more = null
  stage.turn = null; stage.cut = flipped
  if (others.length) {
    more = el('button', { id: 'more', title: others.map((v) => v.name).join(', ') + ' (V)', textContent: view.hits[i] ? 'Next changed view (' + others.length + ' more)' : 'See what changed' })
    more.onclick = nextChanged
  }
  if (shown < 0) return stage.replaceChildren(el('div', { className: 'none' }, el('p', { textContent: 'No screenshot of this view yet at this step. It starts at ' + label(steps[view.at.findIndex((x) => x >= 0)]).toLowerCase() + '.' }), more))
  const frame = view.frames[shown], mode = $('mode').value, hit = i > 0 && shown === i, name = view.name + ', '
  const found = hit && mode !== 'start' ? view.areas[i] : null
  const since = hit && view.gap[i] ? ' since ' + label(steps[view.prev[i]]).toLowerCase() : ''
  const what = !i ? 'Start'
    : !hit ? !view.frames[i] ? 'No screenshot at this step. Showing ' + label(steps[shown]).toLowerCase()
      : (changed[i].length ? 'This view did not change' : 'No view changed at this step') + '. Same as ' + label(steps[shown]).toLowerCase()
    : found && any(found) ? sayChange(found) + (view.own ? '' : since)
    : view.own ? 'Other rounds may show another screen'
    : view.prev[i] < 0 ? 'First screenshot of this view' : 'Changed' + since
  let left = null, leftCaption
  if (mode === 'start') {
    const f = view.frames.findIndex(Boolean)
    if (f !== shown) { left = view.frames[f]; leftCaption = 'First: ' + label(steps[f]).toLowerCase() }
  } else if (mode === 'before' || hit) [left, leftCaption] = beforeAt(view, shown)
  if (left?.src === frame.src) left = null
  const inPlace = left && alike(frame, left), says = el('span', {}, el('span', { className: 'name', textContent: view.name + '. ' }), what)
  stage.two = mode !== 'one' && !!left && (!inPlace || roomForTwo(frame))
  const alt = name + label(steps[shown])
  if (stage.two) stage.replaceChildren(figure(left, found, name + leftCaption, null, true, leftCaption), figure(frame, found, alt, inPlace ? left : null, false, says, more))
  else if (left && mode !== 'one') {
    const now = figure(frame, found, alt, left, false, says, more)
    divide(now, mode === 'start' ? 'Start' : 'Before', mode === 'start' ? 'Now' : 'After', leftCaption)
    stage.replaceChildren(now)
    // The divider starts in the middle of the biggest change, so both sides of it show at once.
    const [x, , w] = mainPlace(found).at ?? [0, 0, 1]
    stage.cut = Math.max(.1, Math.min(.9, x + w / 2))
  } else {
    const turn = (to) => {
      if (inPlace) { if (to !== stage.cut) glide(stage, to); return setCut(stage, to) }
      const at = document.activeElement?.closest?.('.swap') && document.activeElement.value
      drawStage(to)
      if (at) stage.querySelector('.swap [value=' + at + ']').focus()
    }
    const other = flipped && !inPlace
    stage.replaceChildren(figure(other ? left : frame, other ? null : found, other ? name + leftCaption : alt, inPlace ? left : null, false, says, left && swap(stage, leftCaption, turn), more))
  }
  setCut(stage, stage.cut)
  for (const d of [1, -1, 2]) { const j = order[pos + d], v = j >= 0 && viewAt(j), n = v ? v.at[j] : -1; if (n >= 0) image(v.frames[n].src) }
}

function prose(text) {
  const p = el('p', { className: 'prose' })
  text.replaceAll('**', '').split(/`([^`\n]+)`/).forEach((t, i) => p.append(i % 2 ? el('code', { textContent: t }) : t))
  return p
}
const clashing = (s) => s.blockers.filter((j) => !dropped.has(steps[j].sha))
const names = (list) => list.map((j) => steps[j].kind === 'round' ? 'round ' + steps[j].n : steps[j].kind === 'merge' ? 'merge ' + steps[j].sha.slice(0, 7) : steps[j].sha.slice(0, 7)).join(', ')

function drawSide() {
  const s = steps[cur()], out = []
  out.push(el('div', { className: 'kind', textContent: label(s) + (s.date ? ', ' + new Date(s.date).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '') }))
  out.push(el('h2', { textContent: s.kind === 'start' ? 'Before the loop' : s.title }))
  const sha = s.sha ?? s.loggedSha
  if (sha) {
    const short = sha.slice(0, 9)
    const copy = el('button', { textContent: 'Copy hash' })
    copy.onclick = async () => { copy.textContent = await toClipboard(sha) ? 'Copied' : 'Copy failed' }
    out.push(el('div', { className: 'commit' },
      s.url ? el('a', { className: 'sha', href: s.url, target: '_blank', rel: 'noopener', textContent: short }) : el('span', { className: 'sha', textContent: short }),
      s.url ? el('a', { href: s.url, target: '_blank', rel: 'noopener', textContent: 'Open on GitHub' }) : null, copy))
  }
  const meta = []
  if (s.fileCount) meta.push(s.fileCount + (s.fileCount === 1 ? ' file' : ' files') + ', +' + s.added + ' −' + s.removed)
  if (!s.sha) meta.push('This commit is not on ' + run.branch)
  else if (s.url && !s.pushed) meta.push('Not on a remote branch here, so the GitHub link may not open')
  if (s.screens) meta.push('Screens: ' + s.screens.replaceAll('`', ''))
  out.push(el('p', { className: 'meta prose', textContent: meta.join('\n') }))

  if (canDrop(s)) {
    const off = dropped.has(s.sha)
    const keep = el('button', { id: 'keep', textContent: 'Keep' }), drop = el('button', { id: 'drop', textContent: 'Drop' })
    keep.setAttribute('aria-pressed', !off); drop.setAttribute('aria-pressed', off)
    keep.onclick = () => setDrop(s, false); drop.onclick = () => setDrop(s, true)
    out.push(el('div', { id: 'pick' }, keep, drop))
    const open = clashing(s)
    const clean = !s.clash.length ? 'Comes out cleanly.'
      : open.length ? 'Needs a hand merge: later work changed the same lines or files.'
      : 'Should come out cleanly, since you are dropping the later work it clashed with.'
    out.push(el('p', { className: 'note', textContent: clean + (off ? ' Later screenshots still show this change, because they were taken with it in.' : '') }))
    if (s.clash.length && open.length) out.push(el('details', {}, el('summary', { textContent: 'What it clashes with' }),
      el('p', { className: 'prose', textContent: s.clash.join('\n') }), el('p', { className: 'prose', textContent: 'Changed later by ' + names(open) + '.' })))
  } else if (s.gone >= 0) out.push(el('p', { className: 'note', textContent: 'Taken out later in this branch.' }))

  if (s.what) out.push(prose(s.what))
  if (s.shots.length) {
    const grid = el('div', { id: 'shots' })
    for (const shot of s.shots) {
      const b = el('button', { title: shot.label }, shot.video ? el('video', { src: shot.src, muted: true, preload: 'metadata' }) : el('img', { src: shot.src, alt: '', loading: 'lazy' }), el('span', { textContent: shot.label }))
      b.onclick = () => zoom(shot.src, shot.video)
      grid.append(b)
    }
    out.push(el('details', { open: true }, el('summary', { textContent: "This round's own shots (" + s.shots.length + ')' }), grid))
  }
  if (s.loose) out.push(el('details', {}, el('summary', { textContent: 'Loose ends' }), prose(s.loose)))
  $('side').replaceChildren(...out)
  $('side').scrollTop = 0
}

const x = (p) => (order.length > 1 ? p / (order.length - 1) * 100 : 0) + '%'
function drawTicks() {
  const box = $('ticks'), gap = box.clientWidth / Math.max(1, order.length - 1)
  let free = 0 // the next position whose label would not touch the last one
  box.replaceChildren(...order.flatMap((i, p) => {
    const s = steps[i], t = el('i', { className: [hitAt(i) && 'hit', (dropped.has(s.sha) || s.gone >= 0) && 'dropped', p === pos && 'now'].filter(Boolean).join(' ') })
    t.style.left = x(p)
    const text = s.kind === 'start' ? 'Start' : s.kind === 'round' ? s.n : ''
    if (text === '' || p * gap < free) return [t]
    free = p * gap + (p ? 26 : 38)
    const b = el('b', { textContent: text }); b.style.left = x(p)
    return [t, b]
  }))
  $('range').max = order.length - 1
  $('range').value = pos
  $('range').setAttribute('aria-valuetext', label(steps[cur()]) + ', ' + steps[cur()].title)
}

function drawViews() {
  const i = cur(), nav = $('views'), focus = nav.contains(document.activeElement) && document.activeElement.textContent
  const tab = (name, on, title, pick) => {
    const b = el('button', { title, textContent: name })
    b.setAttribute('aria-pressed', on)
    b.onclick = () => { pick(); reorder() }
    return b
  }
  const first = tab('What changed', follow, 'Show the view each step changed most', () => { follow = true })
  first.id = 'follow'
  nav.replaceChildren(first, ...run.views.map((v) => {
    const hit = changed[i].includes(v)
    const b = tab(v.name, !follow && v === view, hit ? 'Changed at this step. Stay on this view' : 'Not changed at this step. Stay on this view', () => { follow = false; view = v })
    b.classList.toggle('hit', hit)
    b.classList.toggle('shown', v === view)
    if (hit) b.setAttribute('aria-description', 'Changed at this step')
    return b
  }))
  if (focus) [...nav.children].find((t) => t.textContent === focus).focus({ preventScroll: true })
  const on = nav.querySelector('.shown'), a = on.offsetLeft - nav.offsetLeft, stuck = first.offsetWidth + 14
  if (a < nav.scrollLeft + stuck || a + on.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = a - stuck
}

// --- the whole run on one page: a close-up of what each step changed, and Drop beside it ---
let cards = null // step -> its card, made when the page is first opened
let lastCard = 0 // the step of the card last focused, to go back to
const boardOpen = () => !$('board').hidden

// The part of a picture to show in a card, as [left, top, width] in shares of the picture's width.
function closeUp(frame, found) {
  const tall = frame.h / frame.w, inside = (at, size) => Math.max(0, Math.min(size, at))
  const main = mainPlace(found)
  if (!main.at) return [0, 0, 1]
  // All the new places together when they are near each other, else the one that tells most.
  const near = main.gone || !found.boxes.length ? [main.at] : found.boxes, edge = (pick, at) => pick(...near.map(at)), left = edge(Math.min, (b) => b[0]), up = edge(Math.min, (b) => b[1])
  const all = [left, up, edge(Math.max, (b) => b[0] + b[2]) - left, edge(Math.max, (b) => b[1] + b[3]) - up]
  const [x, y, w, h] = Math.max(all[2], all[3] * tall * 1.6) < .55 ? all : main.at, top = y * tall, height = h * tall
  if (spread(found)) return [0, inside(up * tall - .03, Math.max(0, tall - 1 / 1.6)), 1]
  const width = Math.min(1, Math.max(w * 1.2, height * 1.2 * 1.6, tall > 1 ? .8 : .38)), room = width / 1.6
  return [inside(x + w / 2 - width / 2, 1 - width), inside(height > room ? top - room * .06 : top + height / 2 - room / 2, Math.max(0, tall - room)), width]
}
function close(i) {
  const v = changed[i][0], box = el('span', { className: 'close' })
  if (!v) { box.append(el('span', { className: 'none', textContent: 'No screenshot shows a change here' })); return box }
  const frame = v.frames[i], [old] = beforeAt(v, i), part = frame.w ? closeUp(frame, v.areas[i]) : [0, 0, 1]
  const cut = (f, [x, y, w]) => {
    const img = el('img', { alt: '', loading: 'lazy', decoding: 'async', draggable: false, src: f.src })
    img.style.cssText = 'width:' + 100 / w + '%;left:' + -x / w * 100 + '%;top:' + -y / w * 160 + '%' + (f.w ? ';aspect-ratio:' + f.w + '/' + f.h : '')
    return img
  }
  const now = cut(frame, part), pair = old && old.src !== frame.src
  box.append(now)
  if (pair) {
    const was = cut(old, alike(frame, old) ? part : [0, 0, 1])
    now.onload = () => { was.loading = 'eager' } // cut off, so it would never count as near the screen
    box.append(el('span', { className: 'old' }, was))
  }
  box.append(el('span', { className: 'tag', textContent: pair ? 'Before' : 'No picture from before' }))
  if (pair && !spread(v.areas[i]) && mainPlace(v.areas[i]).gone) box.append(el('span', { className: 'tag away', textContent: 'Something here was taken away' }))
  return box
}
function makeBoard() {
  cards = new Map()
  const big = el('ul', { className: 'cards' }), small = el('ul', { className: 'rest' })
  steps.forEach((s, i) => {
    if (!i) return
    const full = s.kind === 'round' || changed[i].length > 0
    const open = el('button', { className: 'open' }, full ? close(i) : null, el('span', { className: 'kind', textContent: label(s) }), el('strong', { textContent: s.title }))
    open.onclick = () => showStep(i)
    const drop = canDrop(s) ? el('button', { className: 'toss', textContent: 'Drop' }) : null
    if (drop) {
      drop.setAttribute('aria-label', 'Drop ' + label(s).toLowerCase() + ': ' + s.title)
      drop.onclick = () => setDrop(s, !dropped.has(s.sha))
    }
    const card = el('li', { className: full ? 'card' : '' }, open, full && s.what ? prose(s.what) : null, el('div', { className: 'choose' }, el('span', { className: 'note' }), drop))
    card.step = i
    cards.set(i, card)
    ;(full ? big : small).append(card)
  })
  $('board').replaceChildren(big, ...(small.childElementCount ? [el('h2', { textContent: 'Commits that changed nothing in the screenshots (' + small.childElementCount + ')' }), small] : []))
  if (!cards.size) return $('board').append(el('p', { className: 'none', textContent: 'No rounds yet. They show up here as the loop ships them.' }))
  const rounds = steps.filter((s) => s.kind === 'round').length
  $('boardsum').textContent = rounds + (rounds === 1 ? ' round' : ' rounds') + ', each shown where it changed most'
  $('boardswap').replaceChildren(swap($('board'), 'Switch every picture between before and after', (to) => {
    $('board').style.setProperty('--cut', to)
    $('board').classList.toggle('was', to === 1)
    setCut($('board'), to)
    for (const b of $('boardswap').querySelectorAll('button')) b.setAttribute('aria-pressed', (b.value === 'before') === (to === 1))
  }))
  $('board').turn(0)
}
function markBoard() {
  for (const [i, card] of cards ?? []) {
    const s = steps[i], off = dropped.has(s.sha)
    card.classList.toggle('off', off)
    card.querySelector('.toss')?.setAttribute('aria-pressed', off)
    card.querySelector('.note').textContent = canDrop(s) ? clashing(s).length ? 'Needs a hand merge to drop' : 'Comes out cleanly'
      : s.gone >= 0 ? 'Taken out later in this branch' : !s.sha ? 'This commit is not on ' + run.branch : ''
  }
}
function showBoard(on) {
  play(false)
  if (on && !cards) makeBoard()
  markBoard()
  for (const id of ['stage', 'side', 'views']) $(id).hidden = on
  for (const id of ['board', 'boardbar']) $(id).hidden = !on
  document.documentElement.classList.toggle('whole', on)
  $('whole').setAttribute('aria-pressed', on); $('steps').setAttribute('aria-pressed', !on)
}
function openBoard() {
  if (boardOpen()) return
  showBoard(true)
  lastCard = cur()
  const card = cards.get(cur()) ?? cards.get(1)
  card?.scrollIntoView({ block: 'center' })
  card?.querySelector('.open').focus({ preventScroll: true, focusVisible: true })
}
// Back to one step, showing the same picture its card did.
function showStep(i) {
  showBoard(false)
  follow = true
  if (!order.includes(i)) $('only').checked = false
  reorder()
  jump(order.indexOf(i))
}
function boardKeys(e) {
  const list = [...cards.values()], at = list.indexOf(document.activeElement.closest('li')), key = e.key.toLowerCase()
  if (key === 'w' || key === 'escape') showStep(lastCard)
  else if (key === 'd' && at >= 0 && canDrop(steps[list[at].step])) { const s = steps[list[at].step]; setDrop(s, !dropped.has(s.sha)); list[at].scrollIntoView({ block: 'nearest' }) } // the drop bar may have covered it
  else if (key.startsWith('arrow') && list.length) {
    // Up and down go to the nearest card in the row above or below.
    const from = list[Math.max(0, at)].getBoundingClientRect(), down = key === 'arrowdown' ? 1 : -1
    const row = list.map((c) => [c, c.getBoundingClientRect()]).filter(([, r]) => (r.top - from.top) * down > 1)
      .sort(([, a], [, b]) => (a.top - b.top) * down || Math.abs(a.left - from.left) - Math.abs(b.left - from.left))
    const to = at < 0 ? list[0] : key === 'arrowleft' ? list[at - 1] : key === 'arrowright' ? list[at + 1] : row[0]?.[0]
    to?.querySelector('.open').focus({ focusVisible: true, preventScroll: true })
    to?.scrollIntoView({ block: 'nearest' })
  } else return
  e.preventDefault()
}

function drawDrops() {
  markBoard()
  const list = steps.filter((s) => dropped.has(s.sha)), total = steps.filter(canDrop).length
  $('dropbar').hidden = !list.length
  $('dropsum').replaceChildren(el('strong', { textContent: 'Dropping ' + list.length }), ' of ' + total + ': ' + list.map((s) => s.kind === 'round' ? 'round ' + s.n : s.sha.slice(0, 7)).join(', '))
  $('plain').hidden = true
  $('copy').textContent = 'Copy drop request'
}
const request = () => {
  const list = steps.filter((s) => dropped.has(s.sha)), q = (t) => "'" + t.replaceAll("'", "'\\''") + "'"
  return ['Use the bold-ux-loop skill to drop these changes from ' + run.branch + ' and keep the rest (its "Drop changes" steps):',
    ...list.map((s) => '- ' + label(s) + ': ' + s.title + ' (' + s.sha.slice(0, 9) + ')'), '',
    'node ' + q(run.dropScript) + ' ' + q(run.loop) + ' ' + list.map((s) => s.sha.slice(0, 12)).join(' ') + ' --branch ' + q(run.branch)].join('\n')
}

async function toClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}
function setDrop(s, off) {
  off ? dropped.add(s.sha) : dropped.delete(s.sha)
  try { localStorage.setItem(KEY, JSON.stringify([...dropped])) } catch {}
  const focus = document.activeElement?.id
  drawSide(); drawTicks(); drawDrops()
  $('say').textContent = (off ? 'Dropping ' : 'Keeping ') + label(s).toLowerCase()
  if (focus === 'keep' || focus === 'drop') $(off ? 'drop' : 'keep').focus()
}

function draw() {
  $('where').textContent = pos + ' of ' + (order.length - 1)
  $('prev').disabled = pos === 0
  $('next').disabled = pos === order.length - 1
  view = viewAt(cur())
  drawStage(); drawSide(); drawTicks(); drawViews()
}
// The page's real scroll position is the time axis, so wheel, trackpad and touch all feel native.
const jump = (p) => {
  pos = Math.max(0, Math.min(order.length - 1, p))
  scrollTo(0, pos * STEP)
  draw()
}
function reorder() {
  const keep = cur()
  order = $('only').checked ? steps.map((_, i) => i).filter((i) => i === 0 || hitAt(i)) : steps.map((_, i) => i)
  $('track').style.height = 'calc(100vh + ' + (order.length - 1) * STEP + 'px)'
  jump(Math.max(0, order.findLastIndex((i) => i <= keep)))
}
function play(on) {
  clearInterval(timer)
  timer = null
  $('play').textContent = on ? 'Pause' : 'Play'
  if (!on) return
  if (pos === order.length - 1) jump(0)
  timer = setInterval(() => { jump(pos + 1); if (pos === order.length - 1) play(false) }, 1100)
}
function zoom(src, video, frame, found, old, past) {
  play(false)
  const big = $('zoom').querySelector('.big'), img = video ? null : el('img', { src, alt: 'Full size screenshot' })
  big.replaceChildren(video ? el('video', { src, controls: true, autoplay: true, loop: true }) : frame ? shot(frame, found, img, old, past) : img)
  $('zoom').turn = null
  $('bigswap').replaceChildren(...(old ? [swap($('zoom'), 'Switch between before and after', (to) => { if (to !== $('zoom').cut) glide($('zoom'), to); setCut($('zoom'), to) })] : []))
  setCut($('zoom'), old && $('stage').cut === 1 ? 1 : 0)
  $('size').hidden = !!video
  $('zoom').showModal()
  // Full size opens at the biggest change, not at the top corner.
  const mark = big.querySelector('.areas' + (frame && !past && mainPlace(found).gone ? '.past' : '') + ' i')
  if (mark && !document.body.classList.contains('plain')) mark.scrollIntoView({ block: mark.offsetHeight > big.clientHeight - 80 ? 'start' : 'center', inline: 'center' })
}
const fit = (on) => { $('zoom').classList.toggle('fit', on); $('size').textContent = on ? 'Actual size' : 'Fit width' }

addEventListener('scroll', () => {
  const p = Math.max(0, Math.min(order.length - 1, Math.round(scrollY / STEP)))
  if (p !== pos) { pos = p; draw() }
}, { passive: true })
for (const kind of ['wheel', 'touchstart']) addEventListener(kind, () => timer && play(false), { passive: true })
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(SELECT|TEXTAREA)$/.test(e.target.tagName)) return
  const at = $('zoom').open ? $('zoom') : boardOpen() ? $('board') : $('stage')
  if (e.key.toLowerCase() === 'b' && at.turn) {
    const to = at.cut === 1 ? 0 : 1
    at.turn(to)
    $('say').textContent = to ? 'Before' : 'After'
    return e.preventDefault()
  }
  if ($('zoom').open) return
  if (boardOpen()) return boardKeys(e)
  const s = steps[cur()], go = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]
  if (go) { play(false); jump(pos + go) }
  else if (e.key.toLowerCase() === 'w') openBoard()
  else if (e.key === 'Home') jump(0)
  else if (e.key === 'End') jump(order.length - 1)
  else if (e.key.toLowerCase() === 'v' && changed[cur()].some((v) => v !== view)) nextChanged()
  else if (e.key === ' ' && !/^(BUTTON|INPUT|SUMMARY|A)$/.test(e.target.tagName)) play(!timer)
  else if (e.key.toLowerCase() === 'd' && canDrop(s)) setDrop(s, !dropped.has(s.sha))
  else return
  e.preventDefault()
})
$('whole').onclick = openBoard
$('steps').onclick = () => boardOpen() && showStep(lastCard)
$('board').addEventListener('focusin', (e) => { lastCard = e.target.closest('li')?.step ?? lastCard })
$('prev').onclick = () => { play(false); jump(pos - 1) }
$('next').onclick = () => { play(false); jump(pos + 1) }
$('play').onclick = () => play(!timer)
$('range').oninput = (e) => { play(false); jump(+e.target.value) }
$('only').onchange = reorder
$('mode').onchange = () => drawStage()
$('mark').onchange = () => document.body.classList.toggle('plain', !$('mark').checked)
$('size').onclick = () => fit(!$('zoom').classList.contains('fit'))
$('zoom').onclose = () => $('zoom').querySelector('.big').replaceChildren()
$('reset').onclick = () => { dropped.clear(); try { localStorage.removeItem(KEY) } catch {}; drawSide(); drawTicks(); drawDrops() }
$('copy').onclick = async () => {
  const text = request()
  if (await toClipboard(text)) { $('copy').textContent = 'Copied. Paste it to Claude'; $('say').textContent = 'Copied' }
  else { $('plain').hidden = false; $('plain').value = text; $('plain').select() }
}
$('range').onpointermove = (e) => {
  if (e.pointerType === 'touch') return
  const r = $('ticks').getBoundingClientRect(), p = Math.max(0, Math.min(order.length - 1, Math.round((e.clientX - r.left) / r.width * (order.length - 1))))
  const i = order[p], v = viewAt(i), f = v.at[i]
  $('peek').replaceChildren(...(f >= 0 ? [el('img', { src: v.frames[f].src, alt: '' })] : []), label(steps[i]) + (steps[i].kind === 'start' ? '' : ': ' + steps[i].title))
  $('peek').style.left = Math.max(110, Math.min(r.width - 86, p / Math.max(1, order.length - 1) * r.width + 12)) + 'px'
  $('peek').hidden = false
}
$('range').onpointerleave = () => { $('peek').hidden = true }
addEventListener('resize', () => {
  drawTicks()
  const frame = view.frames[view.at[cur()]], root = $('stage')
  if (frame && root.querySelector(root.two ? 'figure + figure .old' : '.divider') && roomForTwo(frame) !== root.two) drawStage()
})
history.scrollRestoration = 'manual'

document.title = run.title
$('title').textContent = run.title
$('title').title = run.title + ' (' + run.branch + ')'
showBoard(false); drawDrops(); reorder()
}
