// --- the pictures of a step: small ones beside the picture, each opening in its place ---
// Joined into timeline.js. The views a step changed come first, then the shots the round took itself, clips too.
const own = steps.map((s, i) => s.shots.map((p) => {
  const here = (x) => { const list = []; list[i] = x; return list }
  return { id: p.src, name: p.name, own: true, alone: true, frames: here(p), before: here(p.old), at: here(i), prev: here(-1), hits: here(true), areas: here(p.old && run.changes[p.old.hash + ' ' + p.hash]), gap: [], live: [] }
}))
// What the round's log says about its shots, picture by picture.
const shotWords = new Map(steps.flatMap((s) => s.shots.flatMap((p) => [p, p.old]).filter((p) => p?.says).map((p) => [p.src, p.says])))
const setOf = steps.map((_, i) => {
  // A label many rounds used is a view of its own in the list; here it is this round's shot, with this round's before.
  const views = changed[i].filter((v) => !v.id.startsWith('label-')), seen = new Set(views.map((v) => v.frames[i].src))
  return [...views, ...own[i].filter((v) => !seen.has(v.id))]
})
const showing = () => view.frames[view.at[cur() || (hasNow(view) ? newest : 0)]]
// What is on show: a picture, or at the opening every round at once.
const onShow = () => wallOn() ? EVERY.id : showing()?.src
const inSet = (v) => v === EVERY ? { src: EVERY.id } : cur() ? v.frames[cur()] : v.frames[v.at[newest]]

function pick(v) {
  if (!follow) leave()
  every = v === EVERY
  if (!every) view = v
  drawStage(); drawViews(); drawAhead()
}
function nextChanged() {
  const list = worth(cur()), at = list.findIndex((v) => inSet(v).src === onShow())
  const held = $('set').contains(document.activeElement)
  pick(list[(at + 1) % list.length])
  if (held) $('set').querySelector('[aria-current=true]')?.focus()
}
// Drawn small once, one after the other: a dozen screenshots at full size beside every step would fill the memory.
const minis = new Map()
let drawn = Promise.resolve()
function mini(f, key = f.src) {
  if (minis.has(key)) return minis.get(key)
  const hole = el('canvas'), share = f.w ? Math.min(1, f.h * 1.6 / f.w) : 1
  drawn = drawn.then(async () => {
    if (!hole.isConnected) return // somebody moved on
    const small = await cutOut(f, [(1 - share) / 2, 0, share], 168)
    minis.set(key, small)
    hole.replaceWith(small)
  }).catch(() => {})
  return hole
}
function drawSet() {
  const i = cur(), box = $('set'), list = listing() ? [] : worth(i), now = onShow(), there = list.some((v) => inSet(v).src === now)
  const shown = list.length > 1 || (list.length && !there) ? list : []
  if (box.hidden = !follow) return // one screen: that one
  box.hidden = alone || !shown.length && (wallOn() || narrow.matches || !setOf.some((s) => s.length > 1))
  if (box.step !== i || box.children.length !== shown.length) {
    box.step = i
    box.replaceChildren(...shown.map((v) => {
      const p = inSet(v), name = v.own ? own[i].find((o) => o.id === p.src)?.name ?? v.name : v.name
      const small = v === EVERY ? el('span', { className: 'four' }, ...wallViews().flatMap((w, n) => w ? [mini(w.frames[n], 'four ' + w.frames[n].src)] : []).slice(0, 4)) : p.video ? el('video', { src: p.src + '#t=.1', muted: true, preload: 'metadata', tabIndex: -1 }) : mini(p)
      return el('button', { type: 'button', title: shotWords.get(p.src)?.replaceAll('`', '') ?? name, onclick: () => pick(v) }, el('span', { className: p.video ? 'thumb clip' : 'thumb' }, small), el('span', { className: 'name', textContent: name }))
    }))
    box.scrollTop = box.scrollLeft = 0
  }
  shown.forEach((v, n) => box.children[n].setAttribute('aria-current', inSet(v).src === now))
  const on = box.querySelector('[aria-current=true]')
  if (!on) return
  // Not scrollIntoView: the page's own scroll is the time axis.
  if (on.offsetTop < box.scrollTop || on.offsetTop + on.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = on.offsetTop - box.clientHeight / 2
  if (on.offsetLeft < box.scrollLeft || on.offsetLeft + on.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = on.offsetLeft - box.clientWidth / 3
}

// The log's words under the picture. Those about the picture from before take their place when that one shows.
function tell(now, was) {
  const part = (className, text) => { const p = prose(text); p.className = className; return p }
  return el('span', { className: 'says-both' }, part('says-now', now), was ? part('says-was', was) : null)
}
function clip(frame, name) {
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches
  const film = el('video', { src: frame.src, controls: true, muted: true, loop: true, autoplay: !still, playsInline: true })
  film.setAttribute('aria-label', name)
  film.onloadedmetadata = () => { if (film.isConnected) $('app').style.setProperty('--tall', film.videoHeight / film.videoWidth) }
  return el('figure', {}, el('div', { className: 'room' }, film), el('figcaption', {}, shotWords.has(frame.src) ? tell(shotWords.get(frame.src)) : el('span', { textContent: name })))
}
