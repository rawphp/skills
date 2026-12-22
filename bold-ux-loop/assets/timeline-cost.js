// --- what a drop costs: how much has to be merged by hand, which later steps it is tied to, and which to drop along ---
// Joined into timeline.js. The facts come from scripts/ties.mjs.
const costBox = $('cost')
const sentence = (t) => t[0].toUpperCase() + t.slice(1)
const many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's')
const and = (list) => list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list.at(-1) : list[0]

// What still has to go too before this comes out cleanly. Without a known set that is all later work.
const missing = (s) => (s.along ?? steps.map((_, j) => j).filter((j) => j > steps.indexOf(s) && steps[j].sha && steps[j].kind !== 'revert' && !(steps[j].gone >= 0))).filter((j) => !dropped.has(steps[j].sha))
const comesOut = (s) => !missing(s).length
const inTheWay = (s) => comesOut(s) ? [] : s.blockers.filter((j) => !dropped.has(steps[j].sha))
const ease = (s) => run.sent ? '' : comesOut(s) ? 'comes out cleanly' : s.places > 10 ? 'big hand merge' : s.places > 3 ? 'hand merge' : 'small hand merge'

function listed(list) {
  const rounds = list.filter((j) => steps[j].kind === 'round').map((j) => steps[j].n), extra = list.filter((j) => steps[j].kind === 'extra').length, merges = list.length - rounds.length - extra
  return and([...(rounds.length ? [(rounds.length > 1 ? 'rounds ' : 'round ') + (extra || merges ? rounds.join(', ') : and(rounds))] : []), ...(extra ? [many(extra, run.sent ? 'other change' : 'extra commit')] : []), ...(merges ? [many(merges, 'merge')] : [])])
}
function again(s) {
  const list = inTheWay(s)
  return list.length ? 'changed again by ' + (list.length > 4 ? list.length + ' later steps' : listed(list)) : 'later work is built on it'
}

// The offer to drop the later steps too, so that nothing is left to merge by hand.
function takeAlong(i) {
  const s = steps[i], rest = missing(s)
  if (!s.along || !rest.length) return null
  const b = el('button', { type: 'button', className: 'along' }, dropped.has(s.sha) ? 'Drop ' + listed(rest) + ' too' : 'Drop it with ' + listed(rest), el('span', { className: 'note', textContent: 'Then it comes out cleanly' }))
  b.onclick = () => {
    const was = choice(s)
    change(i, 'Dropped ' + short(s) + ' with ' + listed(rest), () => { for (const x of [s, ...rest.map((j) => steps[j])]) { kept.delete(x.sha); dropped.add(x.sha) } })
    settled(i, was)
    if ($('finish').open) $('finish').querySelector('h2').focus()
  }
  return b
}

function drawCost(s) {
  const i = steps.indexOf(s), list = canDrop(s) ? inTheWay(s) : []
  costBox.hidden = !canDrop(s) || comesOut(s)
  if (costBox.hidden) return costBox.replaceChildren()
  const seen = list.filter((j) => changed[j].length), files = s.clash.length
  const pictures = seen.slice(0, 6).map((j) => {
    const v = changed[j][0], frame = v.frames[j], [old] = beforeAt(v, j)
    const b = el('button', { type: 'button', title: steps[j].title, onclick: () => zoom(frame, v.areas[j], old && alike(frame, old) ? old : null) }, close(j), el('span', { textContent: label(steps[j]) }))
    b.setAttribute('aria-label', 'Look at ' + short(steps[j]) + ': ' + steps[j].title)
    return b
  })
  costBox.replaceChildren(...[el('summary', { textContent: sentence(again(s)) }),
    pictures.length ? el('div', { className: 'tied' }, ...pictures) : null,
    el('p', { className: 'note', textContent: 'They share ' + many(s.places, 'place') + ' in ' + many(files, 'file') + ' with it. To drop only this one, Claude sorts those out by hand' + (pictures.length ? '; check these screens after.' : '.') }),
    takeAlong(i)].filter(Boolean))
}

// The work in all the drops together, for the Finish screen.
function sayWork(out) {
  const hard = out.filter((s) => !comesOut(s)), places = hard.reduce((n, s) => n + s.places, 0)
  return el('p', { textContent: !hard.length ? (out.length === 1 ? 'It comes' : 'They all come') + ' out cleanly.'
    : (hard.length === out.length ? '' : out.length - hard.length + (out.length - hard.length === 1 ? ' comes' : ' come') + ' out cleanly. ') + 'Claude has to sort out ' + many(places, 'place') + ' by hand' + (hard.length === out.length ? '' : ' for the other' + (hard.length > 1 ? 's' : '')) + '.' })
}
