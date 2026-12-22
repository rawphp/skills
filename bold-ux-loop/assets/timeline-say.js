// --- in your own words: what should change in a round that stays, or why one goes, and the place in the picture it is about ---
// Joined into timeline.js. One note per step, saved as it is typed. While it is being written, a press on the picture marks the place.
const field = $('words')
// By commit, so a note outlives a rebuild: { text, at: { src, side, view, x, y, tall } }, with x and y as shares of that picture.
const told = (() => { const all = load(KEY + ':notes'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {} })()
const saveTold = () => { try { localStorage.setItem(KEY + ':notes', JSON.stringify(told)) } catch {} }
const noteOf = (s) => { const n = told[s.sha]; return n?.text?.trim() ? n : null }
const toChange = () => toDecide.filter((s) => noteOf(s) && !dropped.has(s.sha))
let writing = false

function drawWords() {
  const s = steps[cur()], n = told[s.sha]
  if (field.step !== s) { stopWriting(); field.step = s; field.value = n?.text ?? '' }
  $('tell').hidden = !canDrop(s)
  field.style.height = 'auto'
  field.style.height = field.scrollHeight + 'px'
  $('where').hidden = !writing
  $('where').firstChild.textContent = n?.at ? 'Place marked' : $('stage').querySelector('.shot') ? 'Press the picture to show where' : ''
  $('unmark').hidden = !n?.at
  $('but').hidden = !noteOf(s)
}
function startWriting() {
  if (writing) return
  play(false)
  writing = true
  document.documentElement.classList.add('writing') // the wheel would take you to another step
  showMark()
  drawWords()
}
function stopWriting() {
  if (!writing) return
  writing = false
  document.documentElement.classList.remove('writing')
  field.blur()
  // A mark without words says nothing.
  if (told[field.step.sha] && !noteOf(field.step)) { delete told[field.step.sha]; saveTold() }
  drawMark(); drawWords()
}
function setNote(part) {
  const { sha } = field.step
  told[sha] = { text: '', ...told[sha], ...part }
  saveTold(); drawMark(); drawWords()
}

// The mark lies on the picture it was made on, before or after, wherever that one shows.
function drawMark() {
  for (const old of $('stage').querySelectorAll('.spot')) old.remove()
  const at = told[steps[cur()].sha]?.at
  if (at) for (const img of $('stage').querySelectorAll('.shot img')) {
    if (img.getAttribute('src') !== at.src) continue
    const dot = el('i'), layer = el('span', { className: img.closest('.old') ? 'spot past' : 'spot' }, dot)
    layer.style.aspectRatio = 1 / at.tall
    dot.style.left = at.x * 100 + '%'; dot.style.top = at.y * 100 + '%'
    img.closest('.shot').append(layer)
  }
}
// Brings the marked picture up when another one of the step is on show.
function showMark() {
  const i = cur(), at = told[steps[i].sha]?.at
  if (!at) return
  const v = worth(i).find((v) => [v.frames[i], beforeAt(v, i)[0]].some((f) => f?.src === at.src))
  if (v && v !== view) pick(v)
  if ($('stage').turn && $('mode').value === 'one') $('stage').turn(at.side === 'before' ? 1 : 0)
}
{
  const stage = $('stage')
  let from = [0, 0]
  // The words keep the focus, so you point and go on typing.
  stage.addEventListener('mousedown', (e) => { if (writing && e.target.closest('.shot')) e.preventDefault() })
  stage.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY] }, true)
  stage.addEventListener('click', (e) => {
    const box = e.target.closest('.shot')
    if (!writing || !box || !e.detail) return // no detail: the Enter key, which has no place
    e.stopPropagation()
    if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 4) return // the divider was dragged
    const r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, old = box.querySelector('.old img')
    const img = old && x < stage.cut ? old : box.querySelector('.pic > img'), p = img.getBoundingClientRect(), src = img.getAttribute('src'), share = (n) => Math.max(0, Math.min(1, n))
    setNote({ at: { src, side: src === showing().src ? 'after' : 'before', view: view.name, x: share(x), y: share((e.clientY - p.top) / p.height), tall: p.height / p.width } })
    $('say').textContent = 'Place marked'
  }, true)
  // Anywhere else on the page: done writing.
  addEventListener('pointerdown', (e) => { if (writing && !e.target.closest('#stage, #set, #tell')) stopWriting() }, true)
  const done = () => { stopWriting(); $('keep').focus() }
  field.onfocus = startWriting
  field.oninput = () => setNote({ text: field.value })
  field.onkeydown = (e) => { if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey && !e.isComposing)) { e.preventDefault(); done() } }
  $('told').onclick = done
  $('unmark').onclick = () => { setNote({ at: undefined }); field.focus() }
}

// For Finish: the marked place close up, or the change itself when none was marked.
function spotted(i) {
  const at = noteOf(steps[i])?.at
  if (!at) return changed[i].length ? close(i) : null
  const w = at.tall > 1 ? .8 : .38, h = w / 1.6, inside = (n, size) => Math.max(0, Math.min(size, n)), x = inside(at.x - w / 2, 1 - w), y = inside(at.y * at.tall - h / 2, Math.max(0, at.tall - h))
  const box = cutTo({ src: at.src, w: 1, h: at.tall }, [x, y, w]), dot = el('i')
  dot.style.left = (at.x - x) / w * 100 + '%'; dot.style.top = (at.y * at.tall - y) / h * 100 + '%'
  box.append(el('span', { className: 'spot' }, dot))
  return box
}
// For the request: the words on one line, and where to look.
function inWords(s, what) {
  const n = noteOf(s), at = n?.at, share = (v) => Math.round(v * 100) + '%'
  return !n ? [] : ['  ' + what + ': ' + n.text.trim().replace(/\s+/g, ' '),
    ...(at ? ['  Where: ' + share(at.x) + ' from the left, ' + share(at.y) + ' from the top of ' + run.loop + '/' + at.src.split('/').map(decodeURIComponent).join('/') + ' (' + at.view + ', ' + at.side + ')'] : [])]
}
