// --- one screen, from the start to now ---
// Joined into timeline.js. Following a screen makes the run about that screen: the film, the arrows and Play have only the
// steps that changed it.

// The steps where a view shows something new. A run without fixed views keeps its start, which has every round in one picture.
const moments = (v) => steps.flatMap((_, i) => (v.hits[i] && !v.live[i]) || (!i && !run.fixed) ? [i] : [])

function followOn(v) {
  play(false)
  follow = false; view = v
  reorder()
}
function leave() {
  play(false)
  follow = true
  reorder()
}
// While it plays, or one step on in one screen, the picture from before gives way to the new one: what moved slides, the rest fades.
let drawnAt = -1
function grow() {
  const last = drawnAt
  drawnAt = pos
  if ((timer || !follow) && last === pos - 1 && $('stage').cut === 0) glide($('stage'), 0, 700)
}

// 1, 2, 3, 5 -> "Rounds 1 to 3 and 5"
function spell(list) {
  const runs = []
  for (const n of list) { const last = runs.at(-1); if (last?.[1] === n - 1) last[1] = n; else runs.push([n, n]) }
  return (list.length > 1 ? 'Rounds ' : 'Round ') + and(runs.flatMap(([a, b]) => b - a > 1 ? [a + ' to ' + b] : a === b ? [a] : [a, b]))
}
// Beside its first picture: who changed it, and who did not.
function screenStory() {
  const list = moments(view), first = list[0], by = list.filter((i) => i !== first).map((i) => steps[i]), rounds = steps.flatMap((s, i) => s.kind === 'round' && i > first && !list.includes(i) ? [i] : [])
  const alone = rounds.filter((i) => view.frames[i]).map((i) => steps[i].n), unseen = rounds.filter((i) => !view.frames[i]).map((i) => steps[i].n)
  return [el('div', { className: 'kind', textContent: 'One screen, from the start to now' }), el('h2', { tabIndex: -1, textContent: view.name }),
    el('p', { className: 'prose', textContent: by.length ? 'Changed ' + (by.length > 1 ? by.length + ' times' : 'once') + ' in this run:' : 'Nothing in this run changed it.' }),
    el('ol', { className: 'story' }, ...by.map((s) => roundRow(s))),
    alone.length ? el('p', { className: 'note', textContent: spell(alone) + ' left it as it was.' }) : null,
    unseen.length ? el('p', { className: 'note', textContent: 'No picture of it was taken at ' + spell(unseen).toLowerCase() + ', so what changed then shows at the next one.' }) : null].filter(Boolean)
}
