// --- coming back: the review was carried out on a new branch, and the page answers it ---
// Joined into timeline.js. `run.review` says which branch was reviewed and at which step it ended; the steps after that
// are the answer. What was asked is known only to the browser it was asked in, so the page also reads without it.
const back = run.review
const before = (part) => load('bold-ux-loop:' + run.loop + ':' + back.from + part)
// The choices carry over to the new branch, until there are some of its own.
const stored = (part) => load(KEY + part) ?? (back ? before(part) : null)
const justBack = !!back && !load(KEY + ':kept')
const object = (x) => x && typeof x === 'object' && !Array.isArray(x) ? x : {}

// Every step that was asked about, or answered: what to do with it, the words, and the commits that did it.
const asks = !back ? [] : (() => {
  const drops = before(''), notes = object(before(':notes'))
  return steps.slice(0, back.at + 1).flatMap((s, i) => {
    const text = notes[s.sha]?.text?.trim() ?? '', by = steps.flatMap((o, j) => j > back.at && !(o.gone >= 0) && o.answers.includes(i) ? [j] : [])
    if (!s.sha || (s.gone >= 0 && s.gone <= back.at)) return []
    const gone = s.gone > back.at, out = gone || (Array.isArray(drops) && drops.includes(s.sha) && !by.length)
    return out || by.length || text ? [{ s, i, text, out, by, done: gone || by.length > 0 }] : []
  })
})()
const said = (text) => '“' + text + '”'
const askOf = (s) => asks.find((a) => a.s === s)
// The notes that still ask for something: one that was carried out is not asked for again.
const stillAsked = (notes) => Object.fromEntries(Object.entries(object(notes)).filter(([sha, n]) => !asks.some((a) => a.done && a.s.sha === sha && a.text === n?.text?.trim())))

// On a step the review touched: what was asked, in the words it was asked in.
function reminder(s) {
  const quote = (says, text) => el('p', { className: 'prose' }, says + (text ? ': ' : '.'), text ? el('span', { className: 'words', textContent: said(text) }) : null)
  const a = askOf(s)
  if (a?.done) return [quote(a.out ? 'Taken out after your review' : 'Changed after your review', a.text)]
  return s.answers.map((i) => quote('For round ' + steps[i].n + ', ' + steps[i].title, askOf(steps[i])?.text))
}

// Where a request shows in the pictures from before the review and now: the marked place, else the one its round changed.
function placeOf({ s, i }) {
  const at = object(before(':notes'))[s.sha]?.at, marked = at && spans.find((v) => [...v.frames].some((f) => f?.src === at.src))
  if (marked) return { v: marked, x: at.x, found: { area: 0, boxes: [[at.x, at.y, .01, .01]], gone: [], was: [], moved: [] } }
  const v = changed[i].find((v) => spans.includes(v)), found = v?.areas[i], [x, , w] = mainPlace(found).at ?? [0, 0, 1]
  return v && { v, x: x + w / 2, found }
}
function look(place, row) {
  every = false
  pick(place.v)
  if ($('stage').querySelector('.divider')) setCut($('stage'), Math.max(.1, Math.min(.9, place.x)))
  for (const b of $('side').querySelectorAll('.done')) b.setAttribute('aria-current', b === row)
}

// The opening of a page that comes back: each request with what was done about it. A change opens at its own step, to be
// judged there; what was taken out shows in the picture beside the list, from before the review and now.
function answered() {
  const part = (name, list, row) => list.length ? [el('h3', { textContent: name }), el('ul', { className: 'answers' }, ...list.map(row))] : []
  const row = (a) => {
    const step = a.by.findLast((j) => changed[j].length), place = placeOf(a), now = place?.v.frames.findLast(Boolean)
    const picture = !a.done ? spotted(a.i) : step ? close(step) : now ? cutTo(now, closeUp(now, place.found)) : null
    const did = a.by.map((j) => steps[j].title).join('. ')
    const b = el('button', { type: 'button', className: 'done', onclick: () => {
      play(false)
      if (a.done && !step && place) return look(place, b)
      goTo(step ?? a.i); $('side').querySelector('h2').focus()
    } }, picture, el('span', { className: 'about' }, el('span', { className: 'kind', textContent: label(a.s) }), el('strong', { textContent: a.s.title }),
      a.text ? el('span', { className: 'words', textContent: said(a.text) }) : null, did ? el('span', { className: 'note', textContent: 'Done: ' + did }) : null,
      a.done ? null : el('span', { className: 'note', textContent: 'No commit says it did this. It goes into your next request' }),
      a.done && !picture ? el('span', { className: 'note', textContent: 'No picture shows the difference' }) : null))
    return el('li', {}, b)
  }
  const missing = asks.filter((a) => !a.done), changes = asks.filter((a) => a.done && !a.out), out = asks.filter((a) => a.done && a.out)
  const others = steps.slice(back.at + 1).filter((s) => s.sha && !s.answers.length && !out.some((a) => steps[a.s.gone] === s))
  const says = [[out, 'taken out'], [changes, 'changed'], [missing, 'not done']].filter(([list]) => list.length).map(([list, what]) => list.length + '\u00a0' + what.replace(' ', '\u00a0')).join(', ')
  const all = steps.slice(1, back.at + 1)
  return [el('div', { className: 'kind', textContent: 'After your review' }), el('h2', { tabIndex: -1, textContent: says || count(others.length, 'commit') + ' since' }),
    ...part('Not done', missing, row), ...part('Changed', changes, row), ...part('Taken out', out, row),
    ...(others.length ? [el('h3', { textContent: 'Also done' }), el('ol', { className: 'story' }, ...others.map((s) => roundRow(s)))] : []),
    el('details', {}, el('summary', { textContent: 'The whole run, ' + count(all.length, 'step') }), el('ol', { className: 'story' }, ...all.map((s) => roundRow(s)))),
    el('p', { className: 'note', textContent: 'This page was made ' + moment(new Date(run.built)) + ', from ' + run.branch + '.' })]
}

// The last word: nothing more to drop or change.
const goAhead = () => 'My review of ' + run.branch + ' is done (loop folder ' + run.loop + '): nothing more to drop or change. Open the pull request from it, or bring the open one up to date (the bold-ux-loop skill\'s "Drop changes", last step).'
