// --- by the keys and by ear: the space bar reads a round to you, the round holds the focus, and what shows is also said ---
// Joined into timeline.js.
let ready = false // from here on the page moves because somebody moved it
let heard = null // the step last said
let turned = -1 // the step whose lead picture has been shown before and after

// Whatever is redrawn, the focus stays on something: the heading of what is on show, from where the notes read on.
const toHeading = () => $('side').querySelector('h2')?.focus({ preventScroll: true })
function hold() {
  const at = document.activeElement
  if (!touched || writing || document.querySelector('dialog[open],#options:popover-open') || (at && at !== document.body && at.isConnected && !at.disabled && at.checkVisibility())) return
  toHeading()
}
for (const id of ['stage', 'side', 'set']) new MutationObserver(hold).observe($(id), { childList: true })
for (const id of ['zoom', 'finish']) $(id).addEventListener('close', hold)

// What the picture on show tells, in words.
function caption() {
  const s = $('stage'), all = s.querySelectorAll('figcaption'), p = all[all.length - 1]?.firstElementChild, part = p?.querySelector(s.cut === 1 ? '.says-was' : '.says-now') ?? p
  return !s.querySelector('figure') ? s.querySelector('.none')?.textContent ?? '' : s.cut === 1 && part === p ? '' : part?.textContent ?? ''
}
const picture = () => {
  const says = caption(), found = !cur() && !wallOn() && hasNow(view) && between(view)
  if (found) return view.name + ', ' + (back ? 'before your review' : 'the start') + ' and now: ' + sayChange(found)
  return !says || wallOn() || view.own || says.startsWith(view.name) ? says : view.name + ': ' + says
}
// Says where you are: what was just done, the step, what is new in it, and where that shows. The heading says the title when it has the focus.
function tellStep(did) {
  hold()
  const s = here(), all = atAll(), title = document.activeElement === $('side').querySelector('h2') ? '' : all ? REST.title : plainName(s).name
  const what = choice(s), first = s.notes?.now?.[0]?.replaceAll('**', '').replaceAll('`', '')
  $('say').textContent = [did, label(s) + (what ? ', ' + (what === 'drop' ? 'dropped' : 'kept') : ''), title, cur() && !all ? first : '', all || one >= 0 ? '' : picture()].filter(Boolean).map((t) => t.replace(/[.\s]+$/, '')).join('. ') + '.'
}
function arrived() {
  const now = cur() + ' ' + one
  if (heard === now) return drawAhead()
  heard = now; turned = -1
  if (ready && !timer) tellStep()
  drawAhead()
}

const MOST = 5 // pictures of one step the space bar goes through; a round can have twenty, and V shows them all
// What the space bar shows next: the lead picture before and after, the next few pictures, what the notes still hold, the next step, Finish.
function ahead() {
  const i = cur(), stage = $('stage'), list = follow && !listing() ? worth(i) : [], k = list.findIndex((v) => inSet(v).src === onShow())
  const turn = (to) => () => { stage.turn(to); if (!to) turned = i; $('say').textContent = [to ? 'Before' : 'After', picture()].filter(Boolean).join('. ') }
  if (i && !listing() && stage.turn && !stage.both) {
    if (stage.cut === 1) return ['After', turn(0)]
    if (k <= 0 && turned !== i) return ['Before', turn(1)]
  }
  if (k < Math.min(list.length, MOST) - 1) return [list[k + 1].own ? 'Next picture' : list[k + 1].name, () => { pick(list[k + 1]); $('say').textContent = picture() }]
  const box = atAll() ? stage.querySelector('.rest') : $('side')
  // Down to the commit and its hash, which nobody needs to decide.
  const end = box.querySelector('.commit')?.getBoundingClientRect().top ?? box.getBoundingClientRect().top + box.scrollHeight - box.scrollTop
  if (end > box.getBoundingClientRect().bottom + 8 && box.scrollTop + box.clientHeight < box.scrollHeight - 1) return [atAll() ? 'More of the list' : 'More of the notes', () => { box.scrollTop += box.clientHeight - 44; $('say').textContent = 'Further down' }]
  const rows = one >= 0 ? restOrder() : order, next = rows[one >= 0 ? rows.indexOf(one) + 1 : pos + 1]
  if (next !== undefined) return [one >= 0 ? 'Next one' : isFolded.has(next) ? REST.title : label(steps[next]), () => goTo(next, one < 0)]
  return toDecide.length ? ['Finish', openFinish] : null
}
function readOn() { ahead()?.[1](); drawAhead() }
function readBack() {
  const box = atAll() ? $('stage').querySelector('.rest') : $('side')
  if (box.scrollTop > 0) box.scrollTop -= box.clientHeight - 44
  else jump(pos - 1)
  drawAhead()
}
function drawAhead() {
  const next = ready && ahead()
  $('ahead').replaceChildren(...(next ? [el('kbd', { textContent: 'Space' }), next[0]] : []))
}
$('side').addEventListener('scroll', drawAhead, { passive: true })
$('side').addEventListener('toggle', drawAhead, true)

const KEYS = { k: 'keep', d: 'drop' }
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(SELECT|TEXTAREA)$/.test(e.target.tagName)) return
  if ($('finish').open) return
  // Held down: the arrows go on, but a choice or a turn is one press each.
  if (e.repeat && /^(.|Enter)$/.test(e.key)) return $('zoom').open || e.preventDefault()
  const at = $('zoom').open ? $('zoom') : $('stage'), key = e.key.toLowerCase()
  if (key === 'b' && at.turn) {
    const to = at.cut === 1 ? 0 : 1
    at.turn(to)
    if (!to) turned = cur()
    $('say').textContent = to ? 'Before' : 'After'
    drawAhead()
    return e.preventDefault()
  }
  if ($('zoom').open) return
  if (key === 'u' || key === 'n') { key === 'u' ? undo() : toNext(); return e.preventDefault() }
  const s = here(), go = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key], free = !e.target.closest('button,summary,a,video,input:not(#range),#options')
  if (go) { play(false); jump(pos + go) }
  else if (e.key === 'Home') jump(0)
  else if (e.key === 'End') jump(order.length - 1)
  else if (key === 'v' && follow && !listing() && worth(cur()).some((v) => inSet(v).src !== onShow())) { nextChanged(); $('say').textContent = picture(); drawAhead() }
  else if (e.key === ' ' && free) timer ? play(false) : e.shiftKey ? readBack() : readOn()
  else if (e.key === 'Enter' && free && $('stage').querySelector('.pic')) [...$('stage').querySelectorAll('.pic')].at(-1).click()
  else if (e.key === '?') $('options').togglePopover()
  else if (key === 'c' && canDrop(s)) field.focus()
  else if (KEYS[key] && (canDrop(s) || atAll())) choose(KEYS[key])
  else if (e.key === 'Escape' && $('options').matches(':popover-open')) return
  else if (e.key === 'Escape' && one >= 0) goTo(one, true)
  else if (e.key === 'Escape' && !follow) leave()
  else return
  e.preventDefault()
})
$('skip').onclick = (e) => { e.preventDefault(); ['keep', 'todo', 'done'].map($).find((b) => b.checkVisibility())?.focus() }
