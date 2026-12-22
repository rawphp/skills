// --- one screen, from the start to now ---
// Joined into timeline.js. Following a screen makes the run about that screen: the film and the arrows have only the steps
// that changed it, Play shows it grow, and any two of its moments can be held side by side.
let held = -1 // the step whose picture is held, to compare the others with

// The steps where a view shows something new. A run without fixed views keeps its start, which has every round in one picture.
const moments = (v) => steps.flatMap((_, i) => (v.hits[i] && !v.live[i]) || (!i && !run.fixed) ? [i] : [])
const screens = run.views.filter((v) => (!v.own || !run.fixed) && moments(v).length > 1)

function followOn(v) {
  play(false)
  follow = false; view = v; held = -1
  reorder()
}
function leave() {
  play(false)
  follow = true
  reorder()
}
// The two steps whose pictures are compared, the older one first.
const pairNow = () => !follow && held >= 0 && held !== cur() && view.frames[cur()] ? [held, cur()].sort((a, b) => a - b) : null
function hold(i) {
  if (held === i) return
  held = i
  drawStage(); drawTicks()
}

// The buttons for it stay the same ones, so that they keep the focus: beside the list of views, or on a phone under the
// picture, and at its opening between Back and Forward, where there is nothing to decide.
function drawTools() {
  const small = narrow.matches, can = follow && !atRest() && !wallOn() && !view.own && screens.includes(view) && (!small || !cur()), many = !follow && order.length > 1
  $('follow').hidden = !can
  $('watch').hidden = !many
  $('hold').hidden = !many || (held < 0 && !view.frames[cur()])
  $('follow').firstChild.toggleAttribute('hidden', !!cur()) // on a step it does not start to play
  $('tools').hidden = !can && !many
  $('follow').lastChild.textContent = cur() ? 'Follow this screen' : 'Watch it change'
  $('follow').title = cur() ? 'Only ' + view.name + ', at each step that changed it' : 'Play ' + view.name + ' from the start to now'
  $('watch').classList.toggle('on', !!timer)
  $('watch').lastChild.textContent = timer ? 'Pause' : 'Play'
  $('watch').title = (timer ? 'Pause' : 'Play ' + view.name + ' from the start to now') + ' (Space)'
  $('hold').lastChild.textContent = held < 0 ? 'Compare from here' : 'Stop comparing'
  $('hold').title = held < 0 ? 'Hold this picture and compare it with any other one' : 'Let go of ' + label(steps[held]).toLowerCase()
  $('whole').textContent = follow ? 'Whole run' : 'All screens'
  $('whole').title = follow ? 'Back to the start and now, and every round by name (Home)' : 'Back to every step, at what it changed most (Escape)'
  $('nothing').hidden ||= can && small
  document.body.classList.toggle('following', !follow)
  const [parent, before] = !small ? [$('views').parentNode, $('whole')] : follow ? [$('pick'), $('nothing')] : [$('set'), $('set').firstChild]
  if ($('tools').parentNode !== parent) parent.insertBefore($('tools'), before)
}
// While a screen is followed, the small pictures are the other screens.
function drawScreens() {
  const box = $('set'), list = screens.includes(view) ? screens : [view, ...screens]
  box.hidden = false
  if (box.step !== 'screens' || box.querySelectorAll('[value]').length !== list.length) {
    box.step = 'screens'
    box.replaceChildren(...($('tools').parentNode === box ? [$('tools')] : []), ...list.map((v) => el('button', { type: 'button', value: v.id, title: v.name, onclick: () => followOn(v) },
      el('span', { className: 'thumb' }, el('img', { src: v.frames.findLast(Boolean).src, alt: '', draggable: false, decoding: 'async' })), el('span', { className: 'name', textContent: v.name }))))
    box.scrollTop = box.scrollLeft = 0
  }
  for (const b of box.querySelectorAll('[value]')) b.setAttribute('aria-current', b.value === view.id)
}
// One step on, the picture that was there gives way to the new one: what moved slides, the rest fades.
let drawnAt = -1
function grow() {
  const last = drawnAt
  drawnAt = pos
  if (!follow && !pairNow() && last === pos - 1 && $('stage').cut === 0) glide($('stage'), 0, 700)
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
    el('ol', { className: 'story' }, ...by.map(roundRow)),
    alone.length ? el('p', { className: 'note', textContent: spell(alone) + ' left it as it was.' }) : null,
    unseen.length ? el('p', { className: 'note', textContent: 'No picture of it was taken at ' + spell(unseen).toLowerCase() + ', so what changed then shows at the next one.' }) : null].filter(Boolean)
}
$('follow').onclick = () => { const all = !cur(); followOn(view); if (all) play(true); $('watch').focus() }
$('watch').onclick = () => play(!timer)
$('hold').onclick = () => hold(held < 0 ? cur() : -1)
