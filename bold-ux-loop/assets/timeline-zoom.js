// --- a picture close up: pinch, drag, press twice, and mark a place on it ---
// Joined into timeline.js. It opens at the change, large enough to read. The words for Keep and Drop come along, so a small thing can be marked where it is large.
const big = $('zoom').querySelector('.big')
let opened = null // the picture that is open: { box, w, h, place, near }, and as it was last seen { close, middle }
let scale = 1 // window pixels for each pixel of the picture

const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
const middle = () => { const r = big.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }
const fitWidth = () => Math.min(1, big.clientWidth / opened.w)
// Down to the whole picture, up to twice its own size, or five times the page on a small picture.
const within = (to) => Math.max(Math.min(fitWidth(), big.clientHeight / opened.h), Math.min(Math.max(2, fitWidth() * 5), to))
const isClose = () => scale > fitWidth() * 1.05

// What lies at `share` of the picture comes to x, y in the window.
function put(to, share, [x, y]) {
  scale = within(to)
  opened.box.style.setProperty('--scale', scale)
  const r = opened.box.getBoundingClientRect()
  big.scrollLeft += r.left + share[0] * r.width - x
  big.scrollTop += r.top + share[1] * r.height - y
  $('size').textContent = isClose() ? 'Fit width' : 'Closer'
  Object.assign(opened, { close: isClose(), middle: shareAt(middle()) })
}
const shareAt = ([x, y]) => { const r = opened.box.getBoundingClientRect(); return [(x - r.left) / r.width, (y - r.top) / r.height] }
let moving = 0
const halt = () => cancelAnimationFrame(moving)
function glideTo(to, share, at) {
  halt()
  if (calm()) return put(to, share, at)
  const from = scale, begun = performance.now(), end = within(to)
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - begun) / 220)), eased = 1 - (1 - t) ** 3
    put(from * (end / from) ** eased, share, at)
    if (t < 1) moving = requestAnimationFrame(step)
  }
  moving = requestAnimationFrame(step)
}
// The change in the middle, or its top edge at the top when it is taller than the window.
function showChange(to) {
  const { place: [x, y, w, h], h: tall } = opened, room = big.clientHeight, at = middle()
  if (h * tall * within(to) > room - 24) put(to, [x + w / 2, y], [at[0], big.getBoundingClientRect().top + 12])
  else put(to, [x + w / 2, y + h / 2], at)
}
const turnSize = (at) => {
  if (isClose()) return glideTo(fitWidth(), shareAt(at ?? middle()), at ?? middle())
  const to = Math.max(opened.near, fitWidth() * 2.5)
  if (at) glideTo(to, shareAt(at), at)
  else showChange(to)
}

async function zoom(frame, found, old, past, from) {
  play(false)
  const img = el('img', { src: frame.src, alt: 'Close up of the screenshot', draggable: false })
  if (!frame.w) {
    try { await img.decode() } catch { return }
    frame = { ...frame, w: img.naturalWidth, h: img.naturalHeight }
  }
  const box = shot(frame, found, img, old, past), z = $('zoom'), at = mainPlace(found).at
  big.replaceChildren(box)
  z.turn = null
  $('bigswap').replaceChildren(...(old ? [swap(z, 'Switch between before and after', (to) => { if (to !== z.cut) glide(z, to); setCut(z, to) })] : []))
  setCut(z, old && $('stage').cut === 1 ? 1 : 0)
  // Your words belong to the step on show, not to a look at another round.
  const mine = canDrop(steps[cur()]) && $('stage').querySelector('.shot img[src="' + CSS.escape(frame.src) + '"]')
  if (mine) z.querySelector('form').prepend($('tell'))
  z.showModal()
  opened = { box, w: frame.w, h: +box.style.getPropertyValue('--h'), place: !at || spread(found) ? [0, 0, 1, 1] : at }
  opened.near = Math.min(1, big.clientWidth / frame.w / (at ? closeUp(frame, found)[2] : 1))
  drawMark(); drawWords()
  if (from) put(from.width / frame.w, from.share, from.at)
  else showChange(opened.near)
  if (writing && mine) field.focus(); else big.focus()
}
$('zoom').onclose = () => {
  halt()
  fingers.clear(); grip = opened = null
  big.replaceChildren()
  $('pick').before($('tell'))
  drawWords()
  if (writing) field.focus()
}
big.onscroll = () => { if (opened) opened.middle = shareAt(middle()) }
// The window turned or changed size: what was in the middle stays there.
function refit() {
  if (!opened) return
  put(opened.close ? scale : fitWidth(), opened.middle, middle())
}
$('size').onclick = () => turnSize()

// Two fingers: the places under them stay under them.
let grip = null
const spanOf = ([a, b]) => ({ wide: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] })
function pinch(points) {
  const now = spanOf(points)
  if (!grip) { halt(); grip = { wide: now.wide, scale, share: shareAt(now.at) } }
  put(grip.scale * now.wide / grip.wide, grip.share, now.at)
}
const fingers = new Map() // the ones on the close-up, where they are now
{
  let from = null, speed = [0, 0], last = 0, tapped = null
  big.addEventListener('mousedown', (e) => { if (writing) e.preventDefault() }) // the words keep the focus
  big.onpointerdown = (e) => {
    if (e.button || !opened) return
    halt()
    big.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, [e.clientX, e.clientY])
    from = fingers.size === 1 ? { x: e.clientX, y: e.clientY, moved: false } : null
    speed = [0, 0]; last = e.timeStamp; grip = null
    if (fingers.size === 2) pinch([...fingers.values()])
  }
  big.onpointermove = (e) => {
    const was = fingers.get(e.pointerId)
    if (!was) return
    const at = [e.clientX, e.clientY]
    if (from && !from.moved && Math.hypot(at[0] - from.x, at[1] - from.y) < 6) return
    if (from) from.moved = true
    fingers.set(e.pointerId, at)
    if (fingers.size === 2) return pinch([...fingers.values()])
    if (fingers.size > 2) return
    const d = [at[0] - was[0], at[1] - was[1]], time = Math.max(1, e.timeStamp - last)
    big.scrollBy(-d[0], -d[1])
    speed = d.map((v, n) => speed[n] * .6 + v / time * .4); last = e.timeStamp
  }
  big.onpointerup = big.onpointercancel = (e) => {
    if (!fingers.delete(e.pointerId)) return
    grip = null
    if (e.type === 'pointercancel' || fingers.size) return
    if (from && !from.moved) return tap(e)
    if (e.timeStamp - last < 60 && !calm()) coast(performance.now())
  }
  // Let go while moving: it runs on and slows down.
  const coast = (then) => {
    moving = requestAnimationFrame((now) => {
      const time = Math.min(40, Math.max(0, now - then))
      big.scrollBy(-speed[0] * time, -speed[1] * time)
      speed = speed.map((v) => v * .995 ** time)
      if (Math.hypot(...speed) > .03) coast(now)
    })
  }
  // While you write a press marks the place. Else two presses go closer there, or back.
  const tap = (e) => {
    const at = [e.clientX, e.clientY], [x, y] = shareAt(at)
    if (writing && $('zoom').contains(field)) { if (x >= 0 && x <= 1 && y >= 0 && y <= 1) markAt(opened.box, $('zoom').cut, ...at); return }
    const twice = tapped && e.timeStamp - tapped.time < 350 && Math.hypot(at[0] - tapped.at[0], at[1] - tapped.at[1]) < 30
    tapped = twice ? null : { time: e.timeStamp, at }
    if (twice) turnSize(at)
  }
  // A trackpad's pinch arrives as a wheel with Ctrl.
  big.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return
    e.preventDefault(); halt()
    put(scale * Math.exp(-e.deltaY * .01), shareAt([e.clientX, e.clientY]), [e.clientX, e.clientY])
  }, { passive: false })
  $('zoom').addEventListener('keydown', (e) => {
    if (e.target === field || e.metaKey || e.ctrlKey || e.altKey) return
    const key = e.key.toLowerCase(), by = { '+': 1.4, '=': 1.4, '-': 1 / 1.4 }[key]
    if (by) glideTo(scale * by, shareAt(middle()), middle())
    else if (key === 'c' && $('zoom').contains(field)) field.focus()
    else return
    e.preventDefault()
  })

  // Two fingers on the picture of a step open it and go on in the same movement.
  const stage = $('stage'), points = (e) => [...e.touches].slice(0, 2).map((t) => [t.clientX, t.clientY])
  let pinching = false
  stage.addEventListener('touchstart', (e) => {
    const box = e.touches.length === 2 && e.target.closest('.shot'), pic = box && box.querySelector('.pic')
    if (!pic) return
    e.preventDefault()
    const { at } = spanOf(points(e)), r = box.getBoundingClientRect()
    pinching = true
    pic.pinch({ width: r.width, share: [(at[0] - r.left) / r.width, (at[1] - r.top) / r.height], at })
    pinch(points(e))
  }, { passive: false })
  stage.addEventListener('touchmove', (e) => {
    if (!pinching) return
    if (e.cancelable) e.preventDefault()
    if (e.touches.length === 2 && opened) pinch(points(e))
  }, { passive: false })
  for (const kind of ['touchend', 'touchcancel']) stage.addEventListener(kind, (e) => { if (pinching) { grip = null; pinching = e.touches.length > 0; if (e.cancelable) e.preventDefault() } })
}

// Where a phone lays its keyboard over the page (Safari does), the page ends above it.
if (window.visualViewport) {
  const seen = visualViewport, root = document.documentElement
  const above = () => {
    const over = writing && Math.abs(seen.scale - 1) < .01 && innerHeight - seen.height > 80
    root.classList.toggle('keys', over)
    root.style.setProperty('--top', seen.offsetTop + 'px'); root.style.setProperty('--high', seen.height + 'px')
    refit()
  }
  for (const kind of ['resize', 'scroll']) seen.addEventListener(kind, above)
}
