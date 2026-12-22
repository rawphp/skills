// --- the review: what is decided, what is left, and what to send at the end ---
// Joined into timeline.js. Every droppable step is undecided until somebody says Keep or Drop.
const canDrop = (s) => !!s.sha && (s.kind === 'round' || s.kind === 'extra') && s.gone < 0
const toDecide = steps.filter(canDrop)
const known = (list) => new Set((Array.isArray(list) ? list : []).filter((sha) => toDecide.some((s) => s.sha === sha)))
// The drops have their own key, as they had before a Keep was saved too.
let dropped = known(stored(''))
const saved = stored(':kept')
let kept = known(saved?.shas)
let lastSha = saved?.at ?? [...dropped].at(-1) // the step last decided, to go on from
let undone = [] // how things stood before each choice made since the page was opened
let resumed = -1 // the step the page opened on because the review had stopped there

const isLeft = (s) => canDrop(s) && !dropped.has(s.sha) && !kept.has(s.sha)
const left = () => toDecide.filter(isLeft)
const choice = (s) => dropped.has(s.sha) ? 'drop' : kept.has(s.sha) ? 'keep' : null
const short = (s) => s.kind === 'round' ? 'round ' + s.n : s.answers.length ? 'your change' : s.sha.slice(0, 7)

function change(i, says, apply) {
  undone.push({ dropped: [...dropped], kept: [...kept], lastSha, i, all: atAll(), says })
  apply()
  if (steps[i].sha) lastSha = steps[i].sha
  resumed = -1
  save()
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify([...dropped]))
    localStorage.setItem(KEY + ':kept', JSON.stringify({ shas: [...kept], at: lastSha, first }))
  } catch {}
}
// The first step left to decide after this one, else the first one skipped. Steps the line hides come last.
function nextLeft(from) {
  const all = steps.map((_, i) => i).filter((i) => isLeft(steps[i])).sort((a, b) => place(a) - place(b)), on = all.filter((i) => posOf(i) >= 0), list = on.length ? on : all
  // The big ones before the rest, also one that was skipped.
  const bigs = first && !isFolded.has(from) ? list.filter((i) => !isFolded.has(i)) : []
  if (bigs.length) return bigs.find((i) => i > from) ?? bigs[0]
  return (isFolded.has(from) ? list.find((i) => isFolded.has(i)) : list.find((i) => place(i) > place(from))) ?? list[0] ?? -1
}
// Keep or Drop. The same answer twice takes it back. A first answer, one step at a time, moves on to the next step left.
function decide(i, what) {
  const s = steps[i], was = choice(s), again = was === what
  stopWriting()
  change(i, (again ? 'Undecided again: ' : what === 'drop' ? 'Dropped ' : 'Kept ') + short(s), () => {
    dropped.delete(s.sha); kept.delete(s.sha)
    if (!again) (what === 'drop' ? dropped : kept).add(s.sha)
  })
  settled(i, was)
}
// After a choice: on to the next step left, or stay where a choice was changed.
function settled(i, was) {
  const next = was || $('finish').open ? -1 : nextLeft(i)
  const picture = next >= 0 && onStage()
  if (next >= 0) { play(false); goTo(next, true); land(picture, i) } else redraw()
  if (!was && !$('finish').open && !left().length && !going()) openFinish()
  tellStep(undone.at(-1).says + '. ' + tally())
}
function undo() {
  const last = undone.pop()
  if (!last) return
  dropped = new Set(last.dropped); kept = new Set(last.kept); lastSha = last.lastSha
  save()
  goTo(last.i, last.all)
  if (!last.all) land(onStage(), last.i, true)
  tellStep('Undone. ' + tally())
}
function toNext() {
  if (!cur() && bigLeft().length) bigFirst(true)
  const i = nextLeft(cur())
  if (i < 0) return
  play(false); goTo(i, true)
  toHeading()
  tellStep()
}
const redraw = () => { if (listing()) drawStage(); drawSide(); drawTicks(); drawReview() }
const tally = () => first && bigLeft().length ? biggest.size - bigLeft().length + ' of the ' + biggest.size + ' biggest decided' : toDecide.length - left().length + ' of ' + toDecide.length + ' decided'

function drawReview() {
  markWall(); drawWords(); drawLive()
  const s = here(), all = atAll(), some = asked.filter(isLeft).length, can = all ? some > 0 || !!agreed() : canDrop(s), open = left().length, last = undone.at(-1)
  $('review').hidden = steps.length < 2
  $('review').classList.toggle('start', !cur())
  $('sum').hidden = !toDecide.length
  $('undo').hidden = !last
  $('didsay').textContent = last?.says ?? ''
  for (const what of ['keep', 'drop']) { $(what).hidden = !can; $(what).setAttribute('aria-pressed', can && (all ? !some && agreed() : choice(s)) === what) }
  $('nothing').hidden = can
  $('nothing').textContent = all && asked.length ? asked.filter((s) => kept.has(s.sha)).length + ' kept, ' + asked.filter((s) => dropped.has(s.sha)).length + ' dropped' : 'Nothing to decide at this step'
  const which = !all || asked.length < 2 ? '' : some && some < asked.length ? 'the other ' + some : 'all ' + asked.length
  $('ease').textContent = !can ? '' : all ? which || ease(asked[0]) : ease(s)
  $('but').textContent = all ? which : 'and change it'
  $('but').hidden = all ? !which : !noteOf(s)
  $('dropsum').replaceChildren(el('strong', { textContent: tally() }))
  $('todo').hidden = !open || isLeft(s) || (all && some > 0)
  const mine = left().every((x) => x.answers.length) // all that is left is what the review asked for
  $('todo').textContent = !cur() && bigLeft().length ? (bigLeft().length < biggest.size ? 'Go on with' : 'Start with') + ' the ' + biggest.size + ' biggest' : back && !cur() && open && mine ? 'Look at your change' + (open > 1 ? 's' : '') : open < toDecide.length ? 'Next to decide' : 'Start deciding'
  if ($('finish').open) drawFinish()
}

const request = () => {
  const list = toDecide.filter((s) => dropped.has(s.sha)), edits = toChange(), q = (t) => "'" + t.replaceAll("'", "'\\''") + "'"
  const lines = (all, what) => all.flatMap((s) => ['- ' + label(s) + ': ' + s.title + ' (' + s.sha.slice(0, 9) + ')', ...inWords(s, what)])
  return [...(list.length ? ['Use the bold-ux-loop skill to drop these changes from ' + run.branch + ' and keep the rest (its "Drop changes" steps):',
    ...lines(list, 'Why'), '',
    'node ' + q(run.dropScript) + ' ' + q(run.loop) + ' ' + list.map((s) => s.sha.slice(0, 12)).join(' ') + ' --branch ' + q(run.branch)] : []),
  ...(edits.length ? [...(list.length ? ['', 'Then change these, which stay in (its "Change what stays" steps):'] : ['Use the bold-ux-loop skill to change these on ' + run.branch + ' (loop folder ' + run.loop + ') and keep everything (its "Change what stays" steps):']), ...lines(edits, 'Change')] : [])].join('\n')
}
async function toClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}

// The button that copies the text to send, and where to paste it. Where copying fails the text shows, to be copied by hand.
function sending(name, done, text, note) {
  const copy = el('button', { type: 'button', id: 'copy', className: 'go', textContent: name, onclick: async () => {
    const plain = $('plain')
    if (await toClipboard(text())) { copy.textContent = done; $('say').textContent = 'Copied' }
    else { plain.hidden = false; plain.value = text(); plain.select() }
  } })
  return [el('div', { className: 'send' }, copy, el('span', { className: 'note', textContent: note })), el('textarea', { id: 'plain', hidden: true, readOnly: true, ariaLabel: 'Text to copy' })]
}

// The last screen: what goes and what should change, with a picture each, and the request to paste.
function openFinish() {
  play(false)
  $('finish').showModal()
  drawFinish()
  $('finish').scrollTop = 0
  $('finish').querySelector('h2').focus()
}
function drawFinish() {
  const open = left(), edits = toChange(), out = toDecide.filter((s) => dropped.has(s.sha)), stay = toDecide.filter((s) => kept.has(s.sha))
  const button = (textContent, onclick, props) => el('button', { type: 'button', textContent, onclick, ...props })
  const go = (s) => { $('finish').close(); follow = true; reorder(); goTo(steps.indexOf(s)); showMark() }
  // One change: its picture and name, the words written about it, and what else to say.
  const line = (s, says, ...more) => el('li', { className: 'out' }, el('button', { type: 'button', className: 'open', onclick: () => go(s) }, spotted(steps.indexOf(s)), el('span', { className: 'about' }, el('span', { className: 'kind', textContent: label(s) }), el('strong', { textContent: plainName(s).name }),
    noteOf(s) ? el('span', { className: 'words', textContent: noteOf(s).text.trim() }) : null, says ? el('span', { className: 'note', textContent: says }) : null)), ...more)
  const parts = [el('h2', { tabIndex: -1, textContent: back && !open.length && !out.length && !edits.length ? 'Your review is done' : open.length === toDecide.length ? 'Nothing decided yet' : open.length ? open.length + ' of ' + toDecide.length + ' left to decide' : toDecide.length === 1 ? 'Decided' : 'All ' + toDecide.length + ' decided' })]
  if (!open.length && going()) parts.push(el('p', { textContent: 'The run may still be going. Later rounds show up here by themselves, so this can wait until it is done.' }))
  if (open.length) parts.push(
    el('p', { textContent: 'You can stop here. What you have not decided stays in, and this page remembers where you were.' }),
    el('div', { className: 'row' }, button(open.length < toDecide.length ? 'Go on deciding' : 'Start deciding', () => { $('finish').close(); toNext() }),
      button('Keep ' + (out.length + stay.length ? 'the other ' : 'all ') + open.length, () => { change(cur(), 'Kept ' + open.length + ' more', () => open.forEach((s) => kept.add(s.sha))); redraw(); $('finish').querySelector('h2').focus() })))
  if (out.length) {
    parts.push(el('h3', { textContent: 'Dropping ' + out.length }), ...(run.sent ? [] : [sayWork(out)]), el('ul', { className: 'outs' }, ...out.map((s) => {
      const i = steps.indexOf(s)
      const back = button('Keep', () => { decide(i, 'keep'); $('finish').querySelector('h2').focus() })
      back.setAttribute('aria-label', 'Keep ' + short(s) + ' after all')
      return line(s, run.sent ? '' : sentence(ease(s)) + (comesOut(s) ? '' : ', ' + again(s)), back, takeAlong(i))
    })))
  }
  if (edits.length) parts.push(el('h3', { textContent: 'Changing ' + edits.length }), el('ul', { className: 'outs' }, ...edits.map((s) => line(s))))
  const over = back && !open.length // nothing is left to say but yes
  if (run.sent) {
    if (out.length + edits.length + stay.length) parts.push(...(out.length + edits.length ? [] : [el('p', { textContent: 'Nothing to drop.' })]), ...sending('Copy my answers', 'Copied. Now paste it', reply, 'Paste it into a message to whoever sent you this page.'))
  } else if (out.length + edits.length || over) {
    if (!(out.length + edits.length)) parts.push(el('p', { textContent: run.branch + ' is the app with what you kept and the changes you asked for.' }))
    parts.push(...sending(edits.length ? 'Copy request' : out.length ? 'Copy drop request' : 'Copy the go-ahead', 'Copied. Paste it to Claude', out.length + edits.length ? request : goAhead,
      'Paste it to Claude to ' + (!(out.length + edits.length) ? 'open the pull request.' : (out.length ? 'take ' + (out.length === 1 ? 'it' : 'these') + ' out' + (edits.length ? ' and make your changes' : '') : 'make ' + (edits.length === 1 ? 'this change' : 'these changes')) + ' on a new branch.')))
  } else if (!open.length) parts.push(el('p', { textContent: 'Nothing to drop. ' + run.branch + ' is what you want as it is.' }))
  parts.push(el('div', { className: 'row end' }, out.length + stay.length ? button('Clear all choices', () => { change(cur(), 'Cleared all choices', () => { dropped.clear(); kept.clear() }); redraw(); $('finish').querySelector('h2').focus() }, { id: 'reset' }) : null,
    undone.length ? button('Undo', () => { undo(); $('finish').querySelector('h2').focus() }) : null, button('Close', () => $('finish').close())))
  $('finish').firstElementChild.replaceChildren(...parts.filter(Boolean))
}
// Half done: open on the next step to decide. All decided: show what to send.
function resume() {
  if (left().length === toDecide.length || justBack) return
  if (!left().length) return going() ? goTo(newest, true) : openFinish()
  resumed = nextLeft(steps.findIndex((s) => s.sha === lastSha))
  goTo(resumed, true)
}
