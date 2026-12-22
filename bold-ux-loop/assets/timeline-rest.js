// --- the commits no picture shows: one stop after the rounds, with one answer for all of them ---
// Joined into timeline.js. Fixes, tests, docs and merges that changed nothing in the pictures are not places on the line of
// their own. They are listed together at its end; one of them can be opened there and decided on alone.
const bare = new Set(steps.flatMap((s, i) => i && s.kind !== 'round' && !s.answers.length && !changed[i].length ? [i] : []))
// With the biggest first (timeline-first.js), all that is not one of them joins the list.
let folded, isFolded, asked
const REST = { kind: 'rest', sha: null, answers: [], gone: -1, title: '' }
function refold(lead) {
  folded = steps.flatMap((_, i) => i && (lead ? !lead.has(i) : bare.has(i)) ? [i] : [])
  isFolded = new Set(folded)
  asked = folded.map((i) => steps[i]).filter(canDrop)
  REST.title = lead ? 'The other ' + count(asked.length, 'change') : count(asked.length || folded.length, COMMIT) + ' no picture shows'
}
refold()
let seeRest = folded.some((i) => canDrop(steps[i])) // with nothing to decide it is no stop, until somebody opens one
let one = -1 // the commit opened in the list
const place = (i) => (isFolded.has(i) ? steps.length : 0) + i // the order things are gone through
const posOf = (i) => order.indexOf(isFolded.has(i) ? folded[0] : i)
const atRest = () => isFolded.has(order[pos])
const atAll = () => atRest() && one < 0
// The list is on show, not a round opened from it that has pictures of its own to look at.
const listing = () => atRest() && (one < 0 || bare.has(one))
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
  change(folded[0], (again ? 'Undecided again: ' : what === 'drop' ? 'Dropped ' : 'Kept ') + count(list.length, COMMIT), () => {
    for (const s of list) { dropped.delete(s.sha); kept.delete(s.sha); if (!again) (what === 'drop' ? dropped : kept).add(s.sha) }
  })
  settled(folded[0], was)
}

// The list, part by part: with a picture, without one, and then what nobody would look for in one.
function restParts() {
  const own = folded.filter((i) => canDrop(steps[i])), seen = own.filter((i) => came(changed[i][0]?.frames[i])).sort((a, b) => weight(b) - weight(a)), others = own.filter((i) => !seen.includes(i)), extra = others.filter((i) => bare.has(i))
  return { seen, unseen: others.filter((i) => !bare.has(i)), app: extra.filter((i) => !steps[i].aside), aside: extra.filter((i) => steps[i].aside), nothing: folded.filter((i) => !own.includes(i)) }
}
const restOrder = () => Object.values(restParts()).flat()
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
  const { seen, unseen, app, aside, nothing } = restParts(), wall = el('div', { className: 'wall' })
  const box = el('div', { className: 'rest' }, ...(seen.length ? [el('div', { className: 'top' }, el('h3', { textContent: 'Each at the place it changed most, the bigger ones first' }), swap(stage, 'Switch all of them between before and after', (to) => { wall.style.setProperty('--cut', to); setCut(stage, to) })), wall] : []),
    ...part('No picture to show', unseen), ...part('In the app\'s code', app), ...part('Only tests and docs', aside), ...part('Nothing to decide', nothing))
  stage.replaceChildren(box)
  // On the page before they are cut out, or they would be dropped as not on show.
  wall.append(...seen.map((i) => { const b = tile(i, changed[i][0], 200), what = choice(steps[i]); if (what) { b.classList.add(what); b.lastChild.append(el('span', { className: 'says', textContent: what === 'drop' ? 'Dropped' : noteOf(steps[i]) ? 'To change' : 'Kept' })) } return b }))
  if (seen.length) { setCut(stage, 0); markWall() }
  box.scrollTop = top
  if (held) box.querySelector('[value="' + held + '"]').focus({ preventScroll: true })
}
function restSide() {
  if (first) {
    const { seen, unseen } = restParts(), most = Math.max(0, ...seen.map((i) => share.get(i) ?? 0)), bareOnes = asked.length - seen.length - unseen.length
    const says = [most ? 'The most any of them changed is ' + percent(most) + ' of its picture.' : '', unseen.length ? count(unseen.length, 'round') + (unseen.length > 1 ? ' have' : ' has') + ' no picture.' : '', bareOnes ? bareOnes + ' changed nothing a picture shows.' : ''].filter(Boolean).join(' ')
    return [isFolded.has(resumed) ? welcome() : null, el('div', { className: 'kind', textContent: 'After the ' + biggest.size + ' biggest' }), el('h2', { tabIndex: -1, textContent: REST.title }),
      el('p', { className: 'prose', textContent: 'Look them over. If one seems wrong, press it to see it large and decide on it alone. Then give one answer for all that are left.' }), says ? el('p', { className: 'note', textContent: says }) : null].filter(Boolean)
  }
  const aside = asked.filter((s) => s.aside).length, app = asked.length - aside, open = asked.filter(isLeft).length
  const says = asked.length === 1 ? 'It is ' + (app ? 'in the app\'s code' : 'only in tests and docs') : !app ? 'All of them are only in tests and docs' : !aside ? 'All of them are in the app\'s code' : app + (app > 1 ? ' are' : ' is') + ' in the app\'s code, ' + aside + ' only in tests and docs'
  return [isFolded.has(resumed) ? welcome() : null, el('div', { className: 'kind', textContent: 'After the rounds' }), el('h2', { tabIndex: -1, textContent: REST.title }),
    asked.length ? el('p', { className: 'prose', textContent: says + '. ' + (open > 1 ? 'Give one answer for all, or press one to read it and decide on it alone.' : 'Press one to read more.') }) : null].filter(Boolean)
}
const toAll = () => el('button', { type: 'button', id: 'all', textContent: '← Back to all of them', onclick: () => { goTo(folded[0], true); $('side').querySelector('h2').focus() } })
