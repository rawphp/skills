// --- a run that is still going: the page notices when it has been made again ---
// Joined into timeline.js. A page opened from a file may not fetch, but it may load a script from beside it: every build
// writes timeline-latest.js, which says what the newest page holds. The page then loads itself again where that disturbs
// nobody (in the background, or when you wait for the next round), and otherwise offers it.
const PLACE = KEY + ':place' // where you were, for the one load that follows
let fresh = null // what the newest page holds, when that is not this one
let stayed = false // this load kept your place, so what is new has to be pointed out
let touched = 0, shownAt = 0 // when you last did something, and when the page last came to the front
for (const kind of ['pointerdown', 'pointermove', 'wheel', 'touchstart', 'keydown', 'click']) addEventListener(kind, () => { touched = performance.now() }, { passive: true, capture: true })

const HOUR = 36e5
const dates = steps.filter((s) => s.kind === 'round' && s.date).map((s) => +new Date(s.date))
const gaps = dates.slice(1).map((d, i) => d - dates[i]).sort((a, b) => a - b), pace = gaps.length > 1 ? gaps[gaps.length >> 1] : 0
// The last build says that the run has ended. Without that it counts as going until it has been quiet for much longer than a round takes.
const going = () => !back && !run.ended && dates.length > 0 && Date.now() - dates.at(-1) < Math.max(2 * HOUR, Math.min(12 * HOUR, pace * 4))
const long = (ms) => ms < 100 * 6e4 ? Math.round(ms / 6e4) + ' min' : Math.round(ms / HOUR) + ' h'
function rhythm() {
  const s = steps.findLast((s) => s.kind === 'round' && s.date), ago = Date.now() - dates.at(-1)
  return label(s) + ' landed ' + (ago < 6e4 ? 'just now' : long(ago) + ' ago') + '.' + (pace >= 6e4 ? ' They come about every ' + long(pace) + '.' : '')
}

const waiting = () => !left().length && (cur() === newest || atRest() || steps[cur()].sha === lastSha)
const landed = () => fresh ? fresh.steps.filter(([sha]) => !steps.some((s) => s.sha === sha)) : []
const busy = () => writing || timer || $('zoom').open || $('finish').open
// Whether loading the page again now disturbs nobody. Another branch is another review, so that is always yours to open.
function quiet() {
  const now = performance.now()
  return !busy() && fresh.branch === run.branch && (document.hidden || !newest || (now - shownAt < 5000 && touched < shownAt) || (waiting() && now - touched > 30000))
}
function update(go) {
  const put = { go: go ?? (waiting() && newest ? 'next' : null), at: cur(), sha: steps[cur()].sha, all: atAll(), view: follow ? null : view.id, picture: onShow(), cut: $('stage').cut, scroll: $('side').scrollTop,
    open: [...$('side').querySelectorAll('details[open]>summary')].map((e) => e.textContent), mark: $('mark').checked, both, first, undone }
  try { if (fresh.branch === run.branch && newest) sessionStorage.setItem(PLACE, JSON.stringify(put)) } catch {}
  location.reload()
}
// Back to where the last page was left, picture and all. False when there is nothing to go back to.
function putBack() {
  let was = null
  try { was = JSON.parse(sessionStorage.getItem(PLACE)); sessionStorage.removeItem(PLACE) } catch {}
  if (!was) return false
  undone = was.undone
  both = !!was.both
  first = !!was.first && biggest.size > 0
  if ($('mark').checked !== was.mark) $('mark').click()
  if (was.view) { view = run.views.find((v) => v.id === was.view) ?? view; follow = view.id !== was.view }
  const same = steps.findIndex((s) => was.sha && s.sha === was.sha), landedAt = steps.findIndex((s) => unseen.has(s.sha)), next = was.go === 'new' ? landedAt : was.go ? nextLeft(same) : -1
  stayed = true
  reorder()
  goTo(next >= 0 ? next : same >= 0 ? same : Math.min(was.at, newest), next >= 0 || was.all)
  if (next >= 0) return true
  const v = worth(cur()).find((v) => inSet(v)?.src === was.picture)
  if (v && was.picture !== onShow()) pick(v)
  if ($('stage').turn) setCut($('stage'), was.cut)
  for (const e of $('side').querySelectorAll('details>summary')) if (was.open.includes(e.textContent)) e.parentNode.open = true
  $('side').scrollTop = was.scroll
  if (was.go === 'next' && toDecide.length && !left().length && !going()) openFinish() // that was the last round
  return true
}

// One row above the choice: what has landed, or that you are up to date. It pushes nothing you press.
function drawLive() {
  const come = landed(), landedHere = come.length || !stayed ? [] : steps.filter((s) => unseen.has(s.sha)), list = come.length ? come : landedHere.map((s) => [s.sha, s.kind === 'round' ? label(s) : '', s.title])
  const other = fresh && fresh.branch !== run.branch, idle = !fresh && !list.length && going() && !left().length
  const n = unseen.size + come.length
  document.title = (n ? '(' + n + ') ' : '') + run.title
  $('done').classList.toggle('go', !left().length && !going())
  $('live').hidden = !(fresh || idle || (list.length && cur()))
  if ($('live').hidden) return
  const [says, more] = other ? [fresh.review ? 'Your review has been carried out' : 'This page was made again, from ' + fresh.branch, '']
    : list.length === 1 ? [(list[0][1] || 'A new change') + ' is in', list[0][2]]
    : list.length ? [list.length + (list.every((l) => l[1]) ? ' new rounds' : ' new changes') + ' are in', '']
    : idle ? ['Up to date', rhythm() + ' The next one ' + (waiting() ? 'opens' : 'shows up') + ' here by itself.'] : [fresh.ended ? 'The run is done' : 'There is a newer version of this page', '']
  const show = idle ? null : el('button', { type: 'button', textContent: list.length > 1 ? 'Show them' : 'Show it', onclick: () => fresh ? update(list.length ? 'new' : null) : (play(false), goTo(steps.indexOf(landedHere[0]), true)) })
  if ($('live').says === says + more) return
  $('live').says = says + more
  $('live').replaceChildren(el('p', {}, el('strong', { textContent: says }), more ? el('span', { className: 'note', textContent: more }) : null), ...(show ? [show] : []))
  if (come.length) $('say').textContent = says
}

window.timelineLatest = (now) => {
  fresh = now.mark === run.mark ? null : now
  if (!fresh || !quiet()) return drawLive()
  // Once for each new page: a copy that still arrives old must not load over and over.
  try { if (sessionStorage.getItem(KEY + ':tried') === fresh.mark) return drawLive(); sessionStorage.setItem(KEY + ':tried', fresh.mark) } catch { return drawLive() }
  update()
}
let asking = null
function ask() {
  const s = el('script', { src: 'timeline-latest.js?' + Date.now() })
  s.onload = () => s.remove()
  s.onerror = () => { s.remove(); clearInterval(asking) } // sent on without that file: the page stays as it is
  document.head.append(s)
}
function watch() {
  if (run.sent) return // nothing newer comes to a copy
  asking = setInterval(ask, 20000)
  addEventListener('focus', ask)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { shownAt = performance.now(); visitHere(); drawLive() }
    ask()
  })
}
