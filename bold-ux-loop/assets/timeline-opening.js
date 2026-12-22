// --- the start step: what the whole run did, and what is new since the last visit ---
// Joined into timeline.js. For somebody who did not watch the run: the app at the start and now in one picture, and
// every round by name beside it.
const newest = steps.length - 1
// Where the run is compared from: the start, or how it stood before the review that has been carried out.
const from = back?.at ?? 0
const wasThen = (v) => v.frames.slice(0, from + 1).findLast(Boolean)
// The views changed since, and of those the ones that look different now, the most different first.
const reworked = run.views.filter((v) => !v.own && v.hits.some((hit, i) => hit && i > from && v.prev[i] >= 0 && !v.live[i]))
function between(v) {
  const was = wasThen(v), now = v.frames.findLast(Boolean), i = v.frames.lastIndexOf(now)
  // One step apart: what changed there is known without the live content.
  return back && was && v.frames.slice(0, i).findLast(Boolean) === was ? v.areas[i] : was && run.changes[was.hash + ' ' + now.hash]
}
const apart = (v) => { const found = between(v); return found && !any(found) ? 0 : found?.area ?? 1 }
const spans = reworked.filter((v) => wasThen(v) && wasThen(v).hash !== v.frames[v.at[newest]].hash && apart(v)).sort((a, b) => apart(b) - apart(a))
// Views are listed in order of importance, so the first with about the biggest difference leads.
const face = run.views.find((v) => spans.includes(v) && apart(v) >= apart(spans[0]) / 2)
if (face) { spans.splice(spans.indexOf(face), 1); spans.unshift(face); leads[0] = face }
// The rounds' own shots may be of any screen, so they cannot stand for the start and now of one.
const hasNow = (v) => newest > 0 && !v.own && !!wasThen(v)
// The views worth going through at a step.
const worth = (i) => (i ? setOf[i] : !face || !wallViews().some(Boolean) ? spans : back ? [...spans, EVERY] : [EVERY, ...spans]).filter((v) => v === EVERY || came(inSet(v)))

// A step is new when the page was opened before without it, and stays new until somebody has been there.
// Opened before the first round there was nothing to compare with, so then none is.
const isNew = new Set(), unseen = new Set()
{
  const last = stored(':seen'), known = new Set(last?.known)
  for (const { sha } of toDecide) if (known.size && (!known.has(sha) || last.unseen?.includes(sha))) { isNew.add(sha); unseen.add(sha) }
  saveSeen()
}
function saveSeen() {
  try { localStorage.setItem(KEY + ':seen', JSON.stringify({ known: toDecide.map((s) => s.sha), unseen: [...unseen] })) } catch {}
}
const visit = (list) => { if (!document.hidden && list.filter((s) => unseen.delete(s.sha)).length) saveSeen() }
const visitHere = () => visit(atAll() ? folded.map((i) => steps[i]) : [here()])

const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')
const day = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), clock = (d) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
const moment = (d) => day(d) + ', ' + clock(d)
function roundRow(s, why = '') {
  const what = choice(s), fresh = isNew.has(s.sha), says = what === 'drop' ? 'Dropped' : noteOf(s) ? 'To change' : what === 'keep' ? 'Kept' : s.gone >= 0 ? 'Taken out' : askOf(s)?.by.length ? 'Changed' : fresh ? 'New' : ''
  const b = el('button', { className: ['told-round', fresh && 'new', what].filter(Boolean).join(' '), onclick: () => { play(false); goTo(steps.indexOf(s)); $('side').querySelector('h2').focus() } },
    el('span', { className: 'n', textContent: s.kind === 'round' ? s.n : '' }), el('strong', { textContent: plainName(s).name }), says ? el('span', { className: 'says', textContent: says }) : null, why ? el('span', { className: 'note', textContent: why }) : null)
  b.setAttribute('aria-label', label(s) + ': ' + s.title + (says ? ', ' + says.toLowerCase() : '') + (why ? '. ' + why : ''))
  return el('li', {}, b)
}
function opening() {
  const [start, ...rest] = steps, lead = [...biggest].map((i) => steps[i]), rounds = rest.filter((s) => s.kind === 'round'), more = rounds.filter((s) => !lead.includes(s)), others = rest.filter((s) => s.kind !== 'round' && !lead.includes(s))
  const built = el('p', { className: 'note', textContent: (going() ? rhythm() : 'This page was made ' + moment(new Date(run.built)) + '.') + (run.ended ? '' : ' Newer rounds show up here by themselves.') })
  const link = commitLink(start)
  if (!rest.length) return [el('div', { className: 'kind', textContent: 'Start, ' + moment(new Date(start.date)) }), el('h2', { tabIndex: -1, textContent: 'No rounds yet' }),
    el('p', { className: 'prose', textContent: 'This is the app before the loop changes anything' + (run.views.length > 1 ? ', in ' + run.views.length + ' screens. Pick one at the top.' : '.') + ' Each round that lands adds a step here, for you to keep or drop.' }), built, link]
  const began = new Date(start.date), to = new Date(rest.findLast((s) => s.date)?.date ?? start.date), all = run.views.filter((v) => !v.own).length
  const out = [], fresh = toDecide.filter((s) => isNew.has(s.sha))
  if (fresh.length) {
    const only = fresh.every((s) => s.kind === 'round')
    out.push(el('div', { id: 'landed' }, el('p', { textContent: count(fresh.length, only ? 'new round' : 'new change') + ' since you were last here' }),
      el('button', { textContent: 'Go to ' + (fresh.length > 1 ? 'the first' : 'it'), onclick: () => { play(false); goTo(steps.indexOf(fresh[0]), true) } })))
  }
  out.push(el('div', { className: 'kind', textContent: moment(began) + ' to ' + (day(began) === day(to) ? clock(to) : moment(to)) }),
    ...(run.sent ? hello() : [el('h2', { tabIndex: -1, textContent: count(rounds.length, 'round') + (all ? ' changed ' + reworked.length + ' of ' + count(all, 'screen') : '') })]),
    ...(lead.length ? [el('h3', { textContent: 'The ' + lead.length + ' biggest' }), el('p', { className: 'note', textContent: 'By how much of the screen is new' + (run.sent ? '' : ' and how hard they are to take out later') + ', not by how good they are. Decide on these, and the others wait in one list for one answer.' }),
      el('ol', { className: 'story' }, ...lead.map((s) => roundRow(s, whyBig(steps.indexOf(s))))), el('h3', { textContent: 'The other ' + count(more.length, 'round') })] : []),
    el('ol', { className: 'story' }, ...more.map((s) => roundRow(s))))
  if (others.length) out.push(el('details', { open: others.some((s) => isNew.has(s.sha)) }, el('summary', { textContent: count(others.length, 'other ' + COMMIT) }), el('ol', { className: 'story' }, ...others.map((s) => roundRow(s)))))
  out.push(built, ...(run.sent ? [] : [link]))
  return out
}
// The first time the picture shows, the start gives way to now, which also shows that the line can be dragged.
function reveal() {
  const stage = $('stage'), bar = stage.querySelector('.divider')
  if (cur() || !bar || matchMedia('(prefers-reduced-motion:reduce)').matches) return
  const picture = bar.parentNode.querySelector('.pic>img'), rest = stage.cut
  let began = 0, last = 1
  const move = (now) => {
    if (!bar.isConnected || stage.cut !== last) return // somebody moved on, or took hold of the line
    began ||= now
    const t = Math.min(1, Math.max(0, (now - began - 500) / 900))
    setCut(stage, last = 1 + (rest - 1) * (t * t * (3 - 2 * t)))
    if (t < 1) requestAnimationFrame(move)
  }
  setCut(stage, 1)
  picture.decode().catch(() => {}).then(() => requestAnimationFrame(move))
}
