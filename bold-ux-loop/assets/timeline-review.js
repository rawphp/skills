// --- the review: what is decided, what is left, and what to send at the end ---
// Joined into timeline.js. Every droppable step is undecided until somebody says Keep or Drop.
const canDrop = (s) => !!s.sha && (s.kind === 'round' || s.kind === 'extra') && s.gone < 0
const toDecide = steps.filter(canDrop)
const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const known = (list) => new Set((Array.isArray(list) ? list : []).filter((sha) => toDecide.some((s) => s.sha === sha)))
// The drops have their own key, as they had before a Keep was saved too.
let dropped = known(load(KEY))
const saved = load(KEY + ':kept')
let kept = known(saved?.shas)
let lastSha = saved?.at ?? [...dropped].at(-1) // the step last decided, to go on from
let undone = [] // how things stood before each choice made since the page was opened
let resumed = -1 // the step the page opened on because the review had stopped there

const isLeft = (s) => canDrop(s) && !dropped.has(s.sha) && !kept.has(s.sha)
const left = () => toDecide.filter(isLeft)
const choice = (s) => dropped.has(s.sha) ? 'drop' : kept.has(s.sha) ? 'keep' : null
const short = (s) => s.kind === 'round' ? 'round ' + s.n : s.sha.slice(0, 7)

function change(i, says, apply) {
  undone.push({ dropped: [...dropped], kept: [...kept], lastSha, i, says })
  apply()
  if (steps[i].sha) lastSha = steps[i].sha
  resumed = -1
  save()
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify([...dropped]))
    localStorage.setItem(KEY + ':kept', JSON.stringify({ shas: [...kept], at: lastSha }))
  } catch {}
}
// The first step left to decide after this one, else the first one skipped. Steps the line hides come last.
function nextLeft(from) {
  const all = steps.map((_, i) => i).filter((i) => isLeft(steps[i])), on = all.filter((i) => order.includes(i)), list = on.length ? on : all
  return list.find((i) => i > from) ?? list[0] ?? -1
}
// Keep or Drop. The same answer twice takes it back. A first answer, one step at a time, moves on to the next step left.
function decide(i, what) {
  const s = steps[i], was = choice(s), again = was === what
  change(i, (again ? 'Undecided again: ' : what === 'drop' ? 'Dropped ' : 'Kept ') + short(s), () => {
    dropped.delete(s.sha); kept.delete(s.sha)
    if (!again) (what === 'drop' ? dropped : kept).add(s.sha)
  })
  settled(i, was)
}
// After a choice: on to the next step left, or stay where a choice was changed.
function settled(i, was) {
  const next = was || boardOpen() || $('finish').open ? -1 : nextLeft(i)
  if (next >= 0) { play(false); goTo(next) } else redraw()
  if (!was && !boardOpen() && !$('finish').open && !left().length) openFinish()
  $('say').textContent = undone.at(-1).says + '. ' + tally() + (next >= 0 ? '. Now ' + label(steps[next]).toLowerCase() + ', ' + steps[next].title : '')
}
function undo() {
  const last = undone.pop()
  if (!last) return
  dropped = new Set(last.dropped); kept = new Set(last.kept); lastSha = last.lastSha
  save()
  if (boardOpen()) { redraw(); focusCard(last.i) } else goTo(last.i)
  $('say').textContent = 'Undone. ' + tally()
}
function toNext() {
  const i = nextLeft(boardOpen() ? lastCard : cur())
  if (i < 0) return
  if (boardOpen()) return focusCard(i)
  play(false); goTo(i)
  $('keep').focus()
}
const redraw = () => { drawSide(); drawTicks(); drawReview() }
const tally = () => toDecide.length - left().length + ' of ' + toDecide.length + ' decided'

function drawReview() {
  markBoard(); markWall()
  const s = steps[cur()], can = canDrop(s), open = left().length, drops = toDecide.filter((d) => dropped.has(d.sha)), last = undone.at(-1)
  $('review').hidden = steps.length < 2
  $('review').classList.toggle('start', !cur())
  $('sum').hidden = !toDecide.length
  $('undo').hidden = !last
  $('didsay').textContent = last?.says ?? ''
  for (const what of ['keep', 'drop']) { $(what).hidden = !can; $(what).setAttribute('aria-pressed', can && choice(s) === what) }
  $('nothing').hidden = can
  $('ease').textContent = can ? ease(s) : ''
  $('dropsum').replaceChildren(el('strong', { textContent: tally() }), el('span', { textContent: drops.length ? '. Dropping ' + drops.length + ': ' + drops.map(short).join(', ') : '' }))
  $('todo').hidden = !open || (!boardOpen() && isLeft(s))
  $('todo').textContent = open < toDecide.length ? 'Next to decide' : 'Start deciding'
  $('todo').classList.toggle('go', !boardOpen())
  $('done').classList.toggle('go', !open)
  if ($('finish').open) drawFinish()
}

const request = () => {
  const list = toDecide.filter((s) => dropped.has(s.sha)), q = (t) => "'" + t.replaceAll("'", "'\\''") + "'"
  return ['Use the bold-ux-loop skill to drop these changes from ' + run.branch + ' and keep the rest (its "Drop changes" steps):',
    ...list.map((s) => '- ' + label(s) + ': ' + s.title + ' (' + s.sha.slice(0, 9) + ')'), '',
    'node ' + q(run.dropScript) + ' ' + q(run.loop) + ' ' + list.map((s) => s.sha.slice(0, 12)).join(' ') + ' --branch ' + q(run.branch)].join('\n')
}
async function toClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}

// The last screen: what goes, with a picture each, what was not decided, and the request to paste.
function openFinish() {
  play(false)
  $('finish').showModal()
  drawFinish()
  $('finish').scrollTop = 0
  $('finish').querySelector('h2').focus()
}
function drawFinish() {
  const open = left(), out = toDecide.filter((s) => dropped.has(s.sha)), stay = toDecide.filter((s) => kept.has(s.sha))
  const button = (textContent, onclick, props) => el('button', { type: 'button', textContent, onclick, ...props })
  const go = (s) => { $('finish').close(); showStep(steps.indexOf(s)) }
  const list = (all) => el('ul', {}, ...all.map((s) => el('li', {}, button(label(s) + ': ' + s.title, () => go(s), { className: 'line' }))))
  const parts = [el('h2', { tabIndex: -1, textContent: open.length === toDecide.length ? 'Nothing decided yet' : open.length ? open.length + ' of ' + toDecide.length + ' left to decide' : toDecide.length === 1 ? 'Decided' : 'All ' + toDecide.length + ' decided' })]
  if (open.length) parts.push(
    el('p', { textContent: 'You can stop here. What you have not decided stays in, and this page remembers where you were.' }),
    el('div', { className: 'row' }, button(open.length < toDecide.length ? 'Go on deciding' : 'Start deciding', () => { $('finish').close(); toNext() }),
      button('Keep ' + (out.length + stay.length ? 'the other ' : 'all ') + open.length, () => { change(cur(), 'Kept ' + open.length + ' more', () => open.forEach((s) => kept.add(s.sha))); redraw(); $('finish').querySelector('h2').focus() })))
  if (out.length) {
    parts.push(el('h3', { textContent: 'Dropping ' + out.length }), sayWork(out), el('ul', { className: 'outs' }, ...out.map((s) => {
      const i = steps.indexOf(s)
      const back = button('Keep', () => { decide(i, 'keep'); $('finish').querySelector('h2').focus() })
      back.setAttribute('aria-label', 'Keep ' + short(s) + ' after all')
      return el('li', { className: 'out' }, el('button', { type: 'button', className: 'open', onclick: () => go(s) }, ...(changed[i].length ? [close(i)] : []), el('span', { className: 'about' }, el('span', { className: 'kind', textContent: label(s) }), el('strong', { textContent: s.title }),
        el('span', { className: 'note', textContent: sentence(ease(s)) + (comesOut(s) ? '' : ', ' + again(s)) }))), back, takeAlong(i))
    })))
    const copy = button('Copy drop request', async () => {
      const text = request(), plain = $('plain')
      if (await toClipboard(text)) { copy.textContent = 'Copied. Paste it to Claude'; $('say').textContent = 'Copied' }
      else { plain.hidden = false; plain.value = text; plain.select() }
    }, { id: 'copy', className: 'go' })
    parts.push(el('div', { className: 'send' }, copy, el('span', { className: 'note', textContent: 'Paste it to Claude to take ' + (out.length === 1 ? 'it' : 'these') + ' out on a new branch.' })), el('textarea', { id: 'plain', hidden: true, readOnly: true, ariaLabel: 'Drop request' }))
  } else if (!open.length) parts.push(el('p', { textContent: 'Nothing to drop. ' + run.branch + ' is what you want as it is.' }))
  if (stay.length) parts.push(el('details', {}, el('summary', { textContent: 'Keeping ' + stay.length }), list(stay)))
  if (open.length) parts.push(el('details', {}, el('summary', { textContent: 'Not decided ' + open.length }), list(open)))
  parts.push(el('div', { className: 'row end' }, out.length + stay.length ? button('Clear all choices', () => { change(cur(), 'Cleared all choices', () => { dropped.clear(); kept.clear() }); redraw(); $('finish').querySelector('h2').focus() }, { id: 'reset' }) : null,
    undone.length ? button('Undo', () => { undo(); $('finish').querySelector('h2').focus() }) : null, button('Close', () => $('finish').close())))
  $('finish').firstElementChild.replaceChildren(...parts.filter(Boolean))
}
// Half done: open on the next step to decide. All decided: show what to send.
function resume() {
  if (left().length === toDecide.length) return
  if (!left().length) return openFinish()
  resumed = nextLeft(steps.findIndex((s) => s.sha === lastSha))
  goTo(resumed)
}
