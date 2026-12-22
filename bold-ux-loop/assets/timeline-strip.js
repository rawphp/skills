// --- the film: one frame per step under the picture, showing the place that step changed ---
// Joined into timeline.js. The step on show opens up. Where the whole run does not fit, the film slides and keeps it in the middle.
const frames = new Map() // step -> its frame
const cells = new Map() // step and view -> its small picture, once painted
let film = null // where everything is, from the last draw
let painting = false

const pictureOf = (i) => { const v = isFolded.has(i) ? null : follow ? changed[i][0] ?? (i ? null : leads[0]) : view; return came(v?.frames[i]) ? v : null }
function layFilm() {
  const width = $('ticks').clientWidth - 8, tall = narrow.matches ? 36 : 46, wide = Math.round(tall * 1.6), rest = Math.max(1, order.length - 1)
  const fits = Math.min(wide, (width - wide) / rest), pitch = Math.max(narrow.matches ? 22 : 16, fits), over = wide + pitch * rest - width
  // A run shorter than the film lies in the middle, under its picture.
  const from = 4 + Math.max(0, -over / 2) - Math.max(0, Math.min(over, pos * pitch + wide / 2 - width / 2))
  const left = (p) => from + p * pitch + (p > pos ? wide - pitch : 0), size = (p) => p === pos ? wide : pitch
  return { tall, wide, pitch, slides: over > 1, left, size, middle: (p) => left(p) + size(p) / 2 }
}
function drawTicks() {
  const box = $('ticks'), f = film = layFilm()
  box.style.setProperty('--tall', f.tall + 'px'); box.style.setProperty('--wide', f.wide + 'px')
  let free = -99 // where the last number ended; the step on show always has its own
  const list = order.map((i, p) => {
    const s = steps[i], v = pictureOf(i), many = isFolded.has(i), text = many ? '+' + (asked.length || folded.length) : s.kind === 'start' ? 'Start' : s.kind === 'round' ? String(s.n) : '', half = text.length * 4 + 4, at = f.middle(p)
    if (!frames.has(i)) frames.set(i, el('span', {}, el('span', { className: 'cell' }), el('b')))
    const frame = frames.get(i), [cell, number] = frame.children, small = v && cells.get(i + ' ' + v.id)
    frame.className = ['frame', !v && 'stub', (many ? asked.length : canDrop(s)) && 'own', (many ? agreed() === 'drop' : dropped.has(s.sha) || s.gone >= 0) && 'dropped', (many ? asked.length && !asked.some(isLeft) && agreed() !== 'drop' : kept.has(s.sha)) && 'kept', p === pos && 'now', (many ? folded.some((j) => isNew.has(steps[j].sha)) : isNew.has(s.sha)) && 'new'].filter(Boolean).join(' ')
    frame.style.left = f.left(p) + 'px'; frame.style.width = f.size(p) + 'px'
    if (small ? cell.firstChild !== small : cell.firstChild) cell.replaceChildren(...(small ? [small] : []))
    const room = at - half >= free && (p >= pos || at + half < f.middle(pos) - 22)
    number.textContent = p === pos || room ? text : ''
    if (number.textContent) free = at + half + 6
    return frame
  })
  const joined = canDrop(here()) ? [...new Set(inTheWay(here()).map(posOf))].filter((p) => p > pos) : []
  for (const old of [...box.children]) if (!list.includes(old)) old.remove()
  // Frames stay in place, so that they slide and open up instead of jumping.
  list.forEach((frame, p) => { if (box.children[p] !== frame) box.insertBefore(frame, box.children[p] ?? null) })
  box.append(...joined.map((p) => { const t = el('u', { className: 'tie' }); t.style.left = f.middle(pos) + 'px'; t.style.width = f.middle(p) - f.middle(pos) + 'px'; return t }))
  $('range').max = order.length - 1
  $('range').value = pos
  $('range').setAttribute('aria-valuetext', label(here()) + ', ' + here().title + ({ keep: ', kept', drop: ', dropped' }[choice(here())] ?? ''))
  paint()
}
// Part of a picture, as closeUp gives it, drawn small.
async function cutOut(frame, [x, y, share], wide) {
  const img = el('img', { src: frame.src }), small = el('canvas', { width: wide, height: Math.round(wide / 1.6) })
  await new Promise((done, fail) => { img.onload = done; img.onerror = () => { miss(frame.src); fail() } })
  await new Promise((done) => window.requestIdleCallback ? requestIdleCallback(done, { timeout: 500 }) : setTimeout(done)) // not while something moves
  // Through a bitmap, which lets go of the large picture at once. Drawn from the image itself, all of them stay in memory.
  const w = img.naturalWidth, high = Math.min(share * w / 1.6, img.naturalHeight - y * w)
  const part = await createImageBitmap(img, x * w, y * w, share * w, high, { resizeWidth: small.width, resizeHeight: Math.max(1, Math.round(small.width * high / share / w)), resizeQuality: 'high' })
  small.getContext('2d').drawImage(part, 0, 0)
  part.close()
  return small
}
// One picture at a time, the nearest first, each drawn once at the size it has here: sixty full screenshots would not stay smooth.
async function paint() {
  if (painting) return
  painting = true
  for (;;) {
    const p = order.map((_, p) => p).filter((p) => { const v = pictureOf(order[p]); return v && !cells.has(order[p] + ' ' + v.id) }).sort((a, b) => Math.abs(a - pos) - Math.abs(b - pos))[0]
    if (p === undefined) break
    const i = order[p], v = pictureOf(i), frame = v.frames[i]
    let small = el('canvas')
    cells.set(i + ' ' + v.id, small) // stays empty when the picture is missing
    try {
      const found = i ? v.areas[i] : null, [x, y, share] = frame.w ? closeUp(frame, found) : [0, 0, 1], at = mainPlace(found).at
      cells.set(i + ' ' + v.id, small = await cutOut(frame, [x, y, share], 160))
      if (at) small.style.setProperty('--at', (at[0] + at[2] / 2 - x) / share) // a narrow frame is cut to the change
    } catch { continue } // a missing picture leaves its frame empty
    if (pictureOf(i) === v) frames.get(i)?.firstChild.replaceChildren(small)
  }
  painting = false
}

// Press a frame to go there; keep hold to move through the run. Where the film slides, it follows the finger.
{
  const bar = $('scrub'), range = $('range')
  let held = null
  const under = (e) => {
    const x = e.clientX - $('ticks').getBoundingClientRect().left
    return Math.max(0, order.findLastIndex((_, p) => film.left(p) <= x))
  }
  const go = (p) => { p = Math.max(0, Math.min(order.length - 1, p)); if (p !== pos) jump(p) }
  bar.onpointerdown = (e) => {
    if (!e.isPrimary || e.button) return
    e.preventDefault()
    play(false)
    range.focus({ preventScroll: true })
    held = { x: e.clientX, pos, moved: false }
    bar.setPointerCapture(e.pointerId)
    if (!film.slides) go(under(e))
  }
  bar.onpointermove = (e) => {
    if (held) {
      held.moved ||= Math.abs(e.clientX - held.x) > 5
      if (film.slides && held.moved) go(held.pos - Math.round((e.clientX - held.x) / film.pitch))
      else if (!film.slides) go(under(e))
    }
    if (e.pointerType !== 'touch') peek(held && film.slides ? pos : under(e))
  }
  bar.onpointerup = (e) => { if (held && film.slides && !held.moved) go(under(e)); held = null }
  bar.onpointercancel = () => { held = null }
  bar.onpointerleave = () => { $('peek').hidden = true }
  range.oninput = (e) => { play(false); jump(+e.target.value) }
}
function peek(p) {
  const i = order[p], v = viewAt(i), at = isFolded.has(i) || unshot(i) ? -1 : v.at[i], s = isFolded.has(i) ? REST : steps[i]
  $('peek').hidden = false
  if ($('peek').step !== i || $('peek').view !== v) {
    Object.assign($('peek'), { step: i, view: v })
    $('peek').replaceChildren(...(at >= 0 && came(v.frames[at]) ? [el('img', { src: v.frames[at].src, alt: '' })] : []), el('span', { textContent: label(s) + (s.kind === 'start' ? '' : ': ' + s.title) }))
  }
  $('peek').style.left = Math.max(110, Math.min($('scrub').clientWidth - 110, film.middle(p))) + 'px'
}
