// --- a long run and little time: the biggest changes first, one answer for the rest ---
// Joined into timeline.js. Big is measured, never judged: how much of a picture is new, and what taking it out later costs.
const FEW = 8 // about what somebody looks at with care in one sitting
const share = new Map() // step -> how much of its picture changed, where there is one to compare with
steps.forEach((_, i) => { const sizes = changed[i].flatMap((v) => v.areas[i] ? [v.areas[i].area] : []); if (sizes.length) share.set(i, Math.max(...sizes)) })
const weight = (() => {
  const of = (list) => Math.max(...list, 0) || 1, known = [...share.values()].sort((a, b) => a - b), usual = known[known.length >> 1] ?? 0
  const area = of(known), places = of(toDecide.map((s) => s.places)), later = of(toDecide.map((s) => s.blockers.length))
  // Without a picture nobody knows the size: it counts as an ordinary one.
  return (i) => (share.get(i) ?? usual) / area + (steps[i].places / places + steps[i].blockers.length / later) / 2
})()
const biggest = new Set((() => {
  const list = steps.flatMap((s, i) => canDrop(s) && !bare.has(i) ? [i] : [])
  return back || list.length < FEW * 1.75 ? [] : list.sort((a, b) => weight(b) - weight(a)).slice(0, FEW).sort((a, b) => a - b)
})())
const bigLeft = () => [...biggest].filter((i) => isLeft(steps[i]))
// While it is on, the film and the arrows have the big ones, and all else is the list at the end.
let first = !!saved?.first && biggest.size > 0 && left().length < toDecide.length
function bigFirst(on) {
  first = on && biggest.size > 0
  save()
  follow = true
  reorder()
}
const percent = (n) => Math.max(1, Math.round(n * 100)) + '%'
// Why it is one of them.
const whyBig = (i) => [share.has(i) ? percent(share.get(i)) + ' of the picture' : '', steps[i].blockers.length ? count(steps[i].blockers.length, 'later step') + ' on the same lines' : ''].filter(Boolean).join(', ')
