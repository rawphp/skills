// --- the commits no picture shows: one stop after the rounds, with one answer for all of them ---
// Joined into timeline.js. Fixes, tests, docs and merges that changed nothing in the pictures are not places on the line of
// their own. They are listed together at its end; one of them can be opened there and decided on alone.
const folded = steps.flatMap((s, i) => i && s.kind !== 'round' && !s.answers.length && !changed[i].length ? [i] : [])
const isFolded = new Set(folded)
let seeRest = folded.some((i) => canDrop(steps[i])) // with nothing to decide it is no stop, until somebody opens one
let one = -1 // the commit opened in the list
const place = (i) => (isFolded.has(i) ? steps.length : 0) + i // the order things are gone through
const posOf = (i) => order.indexOf(isFolded.has(i) ? folded[0] : i)
const atRest = () => isFolded.has(order[pos])
const atAll = () => atRest() && one < 0
const asked = folded.map((i) => steps[i]).filter(canDrop)
const REST = { kind: 'rest', sha: null, answers: [], gone: -1, title: count(asked.length || folded.length, 'commit') + ' no picture shows' }
// What the page is about now: a step, or all of these together.
const here = () => atAll() ? REST : steps[cur()]

// "fix(app): the total is right" -> "The total is right", and Fix.
const SORTS = { fix: 'Fix', feat: 'New', test: 'Tests', tests: 'Tests', docs: 'Docs', refactor: 'Code tidied', perf: 'Speed', chore: 'Upkeep', build: 'Build', ci: 'Build', style: 'Code style' }
function plainName(s) {
  const m = s.kind === 'extra' && s.title.match(/^(\w+)(?:\([^)]*\))?!?:\s+(.+)$/), sort = m && SORTS[m[1].toLowerCase()]
  return sort ? { sort, name: m[2][0].toUpperCase() + m[2].slice(1) } : { sort: '', name: s.title }
}

// Keep or Drop for all that are left. With none left, for all of them, as long as they had the same answer.
const agreed = () => asked.length > 0 && asked.every((s) => choice(s) === choice(asked[0])) ? choice(asked[0]) : null
function decideRest(what) {
  const open = asked.filter(isLeft), was = agreed(), again = was === what
  if (!open.length && !was) return
  const list = open.length ? open : asked
  change(folded[0], (again ? 'Undecided again: ' : what === 'drop' ? 'Dropped ' : 'Kept ') + count(list.length, 'commit'), () => {
    for (const s of list) { dropped.delete(s.sha); kept.delete(s.sha); if (!again) (what === 'drop' ? dropped : kept).add(s.sha) }
  })
  settled(folded[0], was)
}

function drawRest() {
  const stage = $('stage'), top = stage.querySelector('.rest')?.scrollTop ?? 0, held = document.activeElement?.closest?.('.rest button')?.value
  const row = (i) => {
    const s = steps[i], { sort, name } = plainName(s), what = choice(s), on = steps.flatMap((o, k) => o.kind === 'round' && o.blockers?.includes(i) ? [k] : []), out = on.filter((k) => dropped.has(steps[k].sha))
    const lines = out.length ? 'On the same lines as ' + listed(out) + ', which you are dropping' : on.length && on.length < 4 ? 'On the same lines as ' + listed(on) : ''
    const about = [s.kind === 'extra' ? sort : label(s), s.gone >= 0 ? 'Taken out again later' : lines].filter(Boolean).join('. ')
    const b = el('button', { type: 'button', value: i, className: what ?? '', onclick: () => { play(false); goTo(i) } }, el('span', {}, el('strong', { textContent: name }), about ? el('span', { className: 'note', textContent: about }) : null),
      what ? el('span', { className: 'says', textContent: what === 'drop' ? 'Dropped' : noteOf(s) ? 'To change' : 'Kept' }) : null)
    b.setAttribute('aria-current', i === one)
    return el('li', {}, b)
  }
  const part = (name, list) => list.length ? [el('h3', { textContent: name }), el('ul', {}, ...list.map(row))] : []
  const own = folded.filter((i) => canDrop(steps[i]))
  const box = el('div', { className: 'rest' }, ...part('In the app\'s code', own.filter((i) => !steps[i].aside)), ...part('Only tests and docs', own.filter((i) => steps[i].aside)), ...part('Nothing to decide', folded.filter((i) => !own.includes(i))))
  stage.replaceChildren(box)
  box.scrollTop = top
  if (held) box.querySelector('[value="' + held + '"]').focus({ preventScroll: true })
}
function restSide() {
  const aside = asked.filter((s) => s.aside).length, app = asked.length - aside, open = asked.filter(isLeft).length
  const says = asked.length === 1 ? 'It is ' + (app ? 'in the app\'s code' : 'only in tests and docs') : !app ? 'All of them are only in tests and docs' : !aside ? 'All of them are in the app\'s code' : app + (app > 1 ? ' are' : ' is') + ' in the app\'s code, ' + aside + ' only in tests and docs'
  return [isFolded.has(resumed) ? welcome() : null, el('div', { className: 'kind', textContent: 'After the rounds' }), el('h2', { tabIndex: -1, textContent: REST.title }),
    asked.length ? el('p', { className: 'prose', textContent: says + '. ' + (open > 1 ? 'Give one answer for all, or press one to read it and decide on it alone.' : 'Press one to read more.') }) : null].filter(Boolean)
}
const toAll = () => el('button', { type: 'button', id: 'all', textContent: '← Back to all of them', onclick: () => { goTo(folded[0], true); $('side').querySelector('h2').focus() } })
