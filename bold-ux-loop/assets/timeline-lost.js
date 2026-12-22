// --- pictures that did not come along: the page was sent without its folder, or the folder without some of them ---
// Joined into timeline.js. A picture counts as lost once the browser failed to load it. What needs it then does without:
// the stage says so, the film shows a dot, and nothing broken is left on the page.
const lost = new Set()
let alone = false // none of them came along
const came = (f) => !!f && !lost.has(f.src)
const allPictures = new Set([...run.views.flatMap((v) => [...v.frames, ...(v.before ?? [])]), ...steps.flatMap((s) => s.shots.flatMap((p) => [p, p.old]))].filter(Boolean).map((f) => f.src))
let probing = false, telling = 0
function miss(src) {
  if (!allPictures.has(src) || lost.has(src)) return
  lost.add(src)
  if (!probing) probe()
  telling ||= setTimeout(drawLost, 60)
}
// At the first loss, a few from all over the run say whether any came along.
async function probe() {
  probing = true
  const list = [...allPictures].filter((src) => !/\.(mp4|webm)$/i.test(src)), some = list.filter((_, i) => i % Math.ceil(list.length / 12) === 0)
  const got = await Promise.all(some.map((src) => new Promise((done) => { const i = new Image(); i.onload = () => done(true); i.onerror = () => done(false); i.src = src })))
  if (got.some(Boolean)) return
  alone = true
  for (const src of list) lost.add(src)
  drawLost()
}
function drawLost() {
  telling = 0
  const stage = $('stage'), shows = [...stage.querySelectorAll('img,video')].some((e) => lost.has(e.getAttribute('src')))
  if (alone || shows || wallOn()) drawStage(stage.cut === 1 ? 1 : 0)
  else drawSet()
  drawTicks()
}
// A small one leaves its frame empty.
document.addEventListener('error', (e) => {
  if (!/^(IMG|VIDEO)$/.test(e.target.tagName)) return
  // A clip that fails may just be one this browser cannot play.
  if (e.target.tagName === 'IMG') miss(e.target.getAttribute('src'))
  if (e.target.closest('.close,.thumb,#peek')) e.target.remove()
}, true)

const nothing = (title, ...says) => el('div', { className: 'none lost' }, el('strong', { textContent: title }), ...says.map((textContent) => el('p', { textContent })))
const noPictures = () => nothing('The pictures are not here', 'This page shows them from the folder it came in, and it was opened without that folder.',
  'If you got a zip file, unpack it first, then open the page in the unpacked folder. If you got only this page, ask for a copy to send: one zip file with the pictures in it.', 'You can still read what each round changed.')
