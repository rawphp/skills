{
const run = /*DATA*/null
const $ = (id) => document.getElementById(id)
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e }
const STEP = 170 // px of scroll per step: one wheel notch or a short swipe
const KEY = 'bold-ux-loop:' + run.loop + ':' + run.branch
const steps = run.steps

const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }

const label = (s) => s.kind === 'start' ? 'Start' : s.answers.length ? 'Your change' : s.kind === 'round' ? 'Round ' + s.n : s.kind === 'merge' ? 'Merge' : s.kind === 'revert' ? 'Taken out' : s.kind === 'rest' ? 'After the rounds' : 'Extra commit'

/*RETURN*/
/*REVIEW*/
/*SAY*/
/*PICK*/
/*COST*/
/*OPENING*/
/*LIVE*/
/*SET*/
/*REST*/

let follow = true // show the view each step changed most; picking a view stays on that one
let view = run.views[0]
const viewAt = (i) => follow ? leads[i] : view
const hitAt = (i) => follow ? changed[i].length > 0 : view.hits[i] && !view.live[i]
let order = steps.map((_, i) => i)
let pos = 0
let timer = null
const cur = () => one >= 0 ? one : order[pos]
const narrow = matchMedia('(max-width:900px),(max-height:500px)') // a phone, either way up, or a small window

/*FOLLOW*/
/*STRIP*/
/*WALL*/
/*ZOOM*/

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
function glide(root, to, fade) {
  const box = root.querySelector('.shot'), old = box?.querySelector('.old')
  box?.querySelector('.glide')?.remove()
  box?.classList.remove('gliding')
  old?.getAnimations().forEach((a) => a.cancel())
  const moves = box?.moves ?? []
  if (!old || (!fade && !moves.length) || matchMedia('(prefers-reduced-motion:reduce)').matches) return
  const time = { duration: fade ?? 420, easing: 'cubic-bezier(.4,0,.2,1)', direction: to ? 'reverse' : 'normal' }
  const layer = el('span', { className: 'glide' })
  if (moves.length) layer.style.height = box.now.h / parseFloat(box.style.getPropertyValue('--h')) * 100 + '%'
  old.animate([{ clipPath: 'inset(0)', opacity: 1 }, { clipPath: 'inset(0)', opacity: 0 }], time).onfinish = () => { layer.remove(); box.classList.remove('gliding') }
  box.classList.add('gliding')
  for (const [x, y, w, h, dx, dy] of moves) {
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
  b.onclick = () => zoom(frame, found, old, past)
  b.pinch = (from) => zoom(frame, found, old, past, from)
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
  root.classList.toggle('was', to === 1)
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

// A round nobody took a picture of. An older one shows only when it is asked for.
const unshot = (i) => i > 0 && !run.views.some((v) => v.frames[i])
let lookAt = -1
function drawStage(flipped = 0) {
  const i = cur(), pair = pairNow(), over = follow && !i && !timer && hasNow(view), shown = view.at[over ? newest : pair ? pair[1] : i], stage = $('stage'), wasCut = stage.pair && pair && stage.cut > 0 && stage.cut < 1 ? stage.cut : null
  stage.turn = null; stage.cut = flipped; stage.pair = pair
  drawTools(); drawSet() // in this order: the buttons leave the small pictures before those are made anew
  $('whole').hidden = !i && follow
  $('mode').hidden = !i || !follow // the opening is about the whole run, and always start against now
  $('app').classList.toggle('listing', atRest())
  if ($('views').hidden = atRest()) { $('mode').hidden = true; return drawRest() }
  if (wallOn()) return drawWall()
  // On a phone the picture is as wide as the page, so its shape sets how tall the stage is.
  const size = view.frames[shown]
  $('app').style.setProperty('--tall', size?.w ? size.h / size.w : 1)
  if (shown < 0) return stage.replaceChildren(el('div', { className: 'none' }, el('p', { textContent: 'No screenshot of this view yet at this step. It starts at ' + label(steps[view.at.findIndex((x) => x >= 0)]).toLowerCase() + '.' })))
  if (unshot(i) && follow && !timer && lookAt !== i && $('mode').value !== 'start') return stage.replaceChildren(el('div', { className: 'none' }, el('p', { textContent: 'No screenshot was taken of this round. The notes say what it did.' }),
    el('button', { type: 'button', textContent: 'Show the app at ' + label(steps[shown]).toLowerCase(), onclick: () => { lookAt = i; drawStage() } })))
  const frame = view.frames[shown], mode = over ? 'start' : pair ? 'pair' : follow ? $('mode').value : 'one', hit = i > 0 && shown === i && !pair, name = view.name + ', '
  if (frame.video) { setCut(stage, 0); return stage.replaceChildren(clip(frame, view.name)) }
  const found = over && back ? between(view) : pair ? run.changes[view.frames[pair[0]].hash + ' ' + frame.hash] : hit && mode !== 'start' ? view.areas[i] : null
  const since = hit && view.gap[i] ? ' since ' + label(steps[view.prev[i]]).toLowerCase() : ''
  const what = pair ? label(steps[pair[0]]) + ' and ' + label(steps[pair[1]]).toLowerCase() : held === i ? 'Held. Now go to another one, to see both' : !i ? !over ? 'Start' : spans.includes(view) ? back ? 'Before your review and now' : 'The start and now' : 'This view is the same now as ' + (back ? 'before your review' : 'at the start')
    : !hit ? !view.frames[i] ? 'No screenshot at this step. Showing ' + label(steps[shown]).toLowerCase()
      : (changed[i].length ? 'This view did not change' : liveAt(i) ? LIVE : 'No view changed at this step') + '. Same as ' + label(steps[shown]).toLowerCase()
    : view.live[i] ? LIVE
    : found && any(found) ? sayChange(found) + (view.own ? '' : since)
    : view.alone ? found ? 'Looks the same as before' : view.before[i] ? view.name : view.name + '. No picture from before'
    : view.own ? 'Other rounds may show another screen'
    : view.prev[i] < 0 ? 'First screenshot of this view' : 'Changed' + since
  let left = null, leftCaption
  if (mode === 'start') {
    const f = view.frames.findIndex(Boolean)
    if (over) { left = wasThen(view); leftCaption = back ? 'Before your review' : 'Start' }
    else if (f !== shown) { left = view.frames[f]; leftCaption = 'First: ' + label(steps[f]).toLowerCase() }
  } else if (pair) [left, leftCaption] = [view.frames[pair[0]], label(steps[pair[0]])]
  else if (mode === 'before' || hit) [left, leftCaption] = beforeAt(view, shown)
  if (left?.src === frame.src) left = null
  const inPlace = left && alike(frame, left), two = mode !== 'one' && !!left && (!inPlace || roomForTwo(frame)), says = hit && mode !== 'start' && shotWords.has(frame.src) ? tell(shotWords.get(frame.src), left && shotWords.get(left.src)) : el('span', {}, over && two ? 'Now' : pair && two ? label(steps[shown]) : what)
  stage.two = two
  const alt = name + (over ? 'now' : label(steps[shown]))
  if (stage.two) stage.replaceChildren(figure(left, found, name + leftCaption, null, true, leftCaption), figure(frame, found, alt, inPlace ? left : null, false, says))
  else if (left && mode !== 'one') {
    const now = figure(frame, found, alt, left, false, says)
    divide(now, pair ? leftCaption : mode === 'start' && !(over && back) ? 'Start' : 'Before', pair ? label(steps[shown]) : mode === 'start' ? 'Now' : 'After', leftCaption)
    stage.replaceChildren(now)
    // The divider starts in the middle of the biggest change, so both sides of it show at once.
    const [x, , w] = mainPlace(over ? between(view) : found ?? view.areas[shown]).at ?? [0, 0, 1]
    stage.cut = wasCut ?? Math.max(.1, Math.min(.9, x + w / 2)) // comparing one moment after the other, it stays where it was put
  } else {
    const turn = (to) => {
      if (inPlace) { if (to !== stage.cut) glide(stage, to); return setCut(stage, to) }
      const at = document.activeElement?.closest?.('.swap') && document.activeElement.value
      drawStage(to)
      if (at) stage.querySelector('.swap [value=' + at + ']').focus()
    }
    const other = flipped && !inPlace
    stage.replaceChildren(figure(other ? left : frame, other ? null : found, other ? name + leftCaption : alt, inPlace ? left : null, false, says, left && swap(stage, leftCaption, turn)))
  }
  setCut(stage, stage.cut)
  drawMark()
  for (const d of [1, -1, 2]) { const j = order[pos + d], v = j >= 0 && viewAt(j), n = v ? v.at[j] : -1; if (n >= 0) image(v.frames[n].src) }
}

function prose(text) {
  const p = el('p', { className: 'prose' })
  text.replaceAll('**', '').split(/`([^`\n]+)`/).forEach((t, i) => p.append(i % 2 ? el('code', { textContent: t }) : t))
  return p
}
// The notes sorted at build time: what is new first, then why, then bugs fixed on the way, which a drop takes out too.
const texts = (list, props) => el('div', props, ...list.map(prose))
function drawNotes(s) {
  const { now, why, fixed } = s.notes, text = s.what || s.body, all = text.replace(/^\s*[-*•]\s+/gm, '').split('\n').filter((l) => l.trim())
  const part = (name, list) => list.length ? [el('h3', { textContent: name }), texts(list)] : []
  const out = [texts(now, { id: 'now' }), ...part('Why', why), ...part('Also fixed', fixed)]
  // Nothing was left out: no need to say it all again.
  if ([now, why, fixed].flat().join('').length < text.length * .9) out.push(el('details', { id: 'notes' }, el('summary', { textContent: 'Full notes' }), texts(all)))
  return out
}
function commitLink(s) {
  const sha = s.sha ?? s.loggedSha, copy = el('button', { textContent: 'Copy hash' })
  if (!sha) return ''
  const name = el('span', { className: 'sha', textContent: sha.slice(0, 9) })
  copy.onclick = async () => { copy.textContent = await toClipboard(sha) ? 'Copied' : 'Copy failed' }
  return el('div', { className: 'commit' }, s.url ? el('a', { href: s.url, target: '_blank', rel: 'noopener' }, name, ' on GitHub') : name, copy)
}
const welcome = () => {
  const landed = left().filter((d) => isNew.has(d.sha)).length
  return el('p', { id: 'resumed', textContent: 'Welcome back. ' + (toDecide.length - left().length) + ' decided, ' + left().length + ' left' + (landed ? ', ' + landed + ' of them new' : '') + '. This is the next one.' })
}
function drawSide() {
  const s = here(), out = []
  visitHere()
  drawCost(s)
  if (atAll()) { $('side').replaceChildren(...restSide()); $('side').scrollTop = 0; return }
  if (!cur()) { $('side').replaceChildren(...(!follow && run.fixed ? screenStory() : back ? answered() : opening())); $('side').scrollTop = 0; return }
  if (atRest()) { if (folded.length > 1) out.push(toAll()) }
  else if (cur() === resumed) out.push(welcome())
  out.push(el('div', { className: 'kind', textContent: label(s) + (s.date ? ', ' + new Date(s.date).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '') + (isNew.has(s.sha) ? ', new since last time' : '') }))
  out.push(el('h2', { tabIndex: -1, className: s.title.length > 70 ? 'long' : '', textContent: plainName(s).name }))
  out.push(...reminder(s))
  if (s.what || s.body) out.push(...drawNotes(s))
  if (narrow.matches) out.push(costBox)
  else if (costBox.parentNode !== $('review')) $('review').prepend(costBox)
  if (canDrop(s)) {
    const says = []
    if (s.clash.length && comesOut(s)) says.push('It clashed only with later work you are dropping too.')
    if (dropped.has(s.sha)) says.push('Later screenshots still show this change, because they were taken with it in.')
    if (says.length) out.push(el('p', { className: 'note', textContent: says.join(' ') }))
  } else if (s.gone >= 0 && !askOf(s)) out.push(el('p', { className: 'note', textContent: 'Taken out later in this branch.' }))

  if (s.loose) out.push(el('details', {}, el('summary', { textContent: 'Loose ends' }), prose(s.loose)))
  out.push(commitLink(s))
  const meta = []
  if (s.fileCount) meta.push(s.fileCount + (s.fileCount === 1 ? ' file' : ' files') + ', +' + s.added + ' −' + s.removed)
  if (!s.sha) meta.push('This commit is not on ' + run.branch)
  else if (s.url && !s.pushed) meta.push('Not on a remote branch here, so the GitHub link may not open')
  if (s.screens) meta.push('Screens: ' + s.screens.replaceAll('`', ''))
  out.push(el('p', { className: 'meta prose', textContent: meta.join('\n') }))
  $('side').replaceChildren(...out)
  $('side').scrollTop = 0
}

// The view on show. The first choice follows what each step changed most; any other stays on that view.
function drawViews() {
  const i = cur(), list = $('views'), says = (v) => { const n = moments(v).length - 1; return v.own || (!follow && v === view) ? '' : n ? ', ' + count(n, 'change') : ', no change' }
  const stay = el('optgroup', { label: 'Follow one screen' }, ...run.views.map((v) => el('option', { value: v.id, textContent: v.name + says(v) })))
  list.replaceChildren(el('option', { value: '', textContent: follow && wallOn() ? EVERY.name : follow ? view.name + (run.fixed && view === changed[i][0] && view.prev[i] >= 0 && !view.live[i] ? ', changed most' : !i && view === spans[0] ? ', changed most' : '') : 'What each step changed most' }), stay)
  list.value = follow ? '' : view.id
}

// --- close-ups: the place a step changed ---
// The part of a picture to show close up, as [left, top, width] in shares of the picture's width.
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
  const v = changed[i][0], f = v?.frames[i]
  return f ? cutTo(f, f.w ? closeUp(f, v.areas[i]) : [0, 0, 1]) : el('span', { className: 'close' })
}
function cutTo(f, [x, y, w]) {
  const box = el('span', { className: 'close' }), img = el('img', { alt: '', loading: 'lazy', decoding: 'async', draggable: false, src: f.src })
  img.style.cssText = 'width:' + 100 / w + '%;left:' + -x / w * 100 + '%;top:' + -y / w * 160 + '%' + (f.w ? ';aspect-ratio:' + f.w + '/' + f.h : '')
  box.append(img)
  return box
}
// To a step. One that no picture shows opens in its list, or the list alone.
function goTo(i, all) {
  if (isFolded.has(i)) seeRest = true
  if (posOf(i) < 0) { $('only').checked = false; follow = true; reorder() }
  jump(posOf(i), isFolded.has(i) && !all ? i : -1)
}
const choose = (what) => atAll() ? decideRest(what) : decide(cur(), what)
const KEYS = { k: 'keep', d: 'drop' }

function draw() {
  $('prev').disabled = pos === 0
  $('next').disabled = pos === order.length - 1
  view = viewAt(cur())
  drawStage(); drawSide(); drawTicks(); drawViews(); drawReview(); drawTools()
  grow()
}
// The page's real scroll position is the time axis, so wheel, trackpad and touch all feel native.
const jump = (p, row = -1) => {
  one = row
  pos = Math.max(0, Math.min(order.length - 1, p))
  scrollTo(0, pos * STEP)
  draw()
}
function reorder() {
  const keep = cur()
  if (follow) held = -1
  const rounds = steps.map((_, i) => i).filter((i) => !isFolded.has(i))
  order = !follow ? moments(view) : $('only').checked ? rounds.filter((i) => i === 0 || hitAt(i)) : [...rounds, ...(seeRest ? folded.slice(0, 1) : [])]
  $('track').style.height = 'calc(100vh + ' + (order.length - 1) * STEP + 'px)'
  jump(posOf(keep) >= 0 ? posOf(keep) : Math.max(0, order.findLastIndex((i) => i <= keep && !isFolded.has(i))))
}
function play(on) {
  clearInterval(timer)
  timer = null
  $('play').textContent = on ? 'Pause' : 'Play the run'
  if (!on) return drawTools()
  const end = order.findLastIndex((i) => !isFolded.has(i))
  timer = setInterval(() => {
    const i = order[pos + 1], v = i >= 0 && viewAt(i), next = v && v.frames[v.at[i]]
    if (next && !follow && !image(next.src).complete) return // a large picture still on its way
    jump(pos + 1)
    if (pos >= end) play(false)
  }, follow ? 1100 : 1700)
  jump(pos >= end ? 0 : pos)
}
addEventListener('scroll', () => {
  const p = Math.max(0, Math.min(order.length - 1, Math.round(scrollY / STEP)))
  if (p !== pos) { pos = p; one = -1; draw() }
}, { passive: true })
for (const kind of ['wheel', 'touchstart']) addEventListener(kind, () => timer && play(false), { passive: true })
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(SELECT|TEXTAREA)$/.test(e.target.tagName)) return
  if ($('finish').open) return
  const at = $('zoom').open ? $('zoom') : $('stage')
  if (e.key.toLowerCase() === 'b' && at.turn) {
    const to = at.cut === 1 ? 0 : 1
    at.turn(to)
    $('say').textContent = to ? 'Before' : 'After'
    return e.preventDefault()
  }
  if ($('zoom').open) return
  const key = e.key.toLowerCase()
  if (key === 'u' || key === 'n') { key === 'u' ? undo() : toNext(); return e.preventDefault() }
  const s = here(), go = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]
  if (go) { play(false); jump(pos + go) }
  else if (e.key === 'Home') jump(0)
  else if (e.key === 'End') jump(order.length - 1)
  else if (key === 'v' && !follow) followOn(screens[(screens.indexOf(view) + 1) % screens.length] ?? view)
  else if (key === 'v' && worth(cur()).some((v) => inSet(v).src !== onShow())) nextChanged()
  else if (e.key === ' ' && !/^(BUTTON|INPUT|SUMMARY|A|VIDEO)$/.test(e.target.tagName)) play(!timer)
  else if (key === 'c' && canDrop(s)) field.focus()
  else if (KEYS[key] && (canDrop(s) || atAll())) choose(KEYS[key])
  else if (e.key === 'Escape' && one >= 0) goTo(one, true)
  else if (e.key === 'Escape' && !follow) leave()
  else return
  e.preventDefault()
})
$('whole').onclick = () => { play(false); follow ? jump(0) : leave(); $('side').querySelector('h2').focus() }
$('prev').onclick = () => { play(false); jump(pos - 1) }
$('next').onclick = () => { play(false); jump(pos + 1) }
$('play').onclick = () => { play(!timer); $('options').hidePopover() }
$('only').onchange = reorder
$('mode').onchange = () => { drawStage(); $('options').hidePopover() }
$('views').onchange = (e) => { const v = run.views.find((v) => v.id === e.target.value); v ? followOn(v) : leave() }
$('mark').onchange = () => document.body.classList.toggle('plain', !$('mark').checked)
for (const what of ['keep', 'drop']) $(what).onclick = () => choose(what)
$('undo').onclick = undo
$('todo').onclick = toNext
$('done').onclick = openFinish
addEventListener('resize', () => {
  refit()
  drawTicks(); drawWords()
  if (wallOn()) return drawStage()
  const frame = showing(), root = $('stage')
  if (frame && root.querySelector(root.two ? 'figure + figure .old' : '.divider') && roomForTwo(frame) !== root.two) drawStage()
})
// On a phone Back and Forward sit beside Keep and Drop, under the thumb, and Compare moves into the options.
const dock = () => {
  if (narrow.matches) { $('pick').prepend($('prev')); $('pick').append($('next')); $('options').prepend($('mode')) }
  else { $('scrub').before($('prev')); $('scrub').after($('next')); $('views').after($('mode')) }
}
narrow.addEventListener('change', () => { dock(); drawSide(); drawTools(); drawSet() })
history.scrollRestoration = 'manual'

$('title').textContent = run.title
$('title').title = run.title + ' (' + run.branch + ')'
document.documentElement.classList.toggle('empty', !newest)
dock(); reorder()
if (!putBack()) { resume(); reveal() }
watch()
}
