// --- a choice lands: the picture you decided on goes into its place on the film, and comes back out of it with Undo ---
// Joined into timeline.js. The next round is there at once, under it; nothing waits for the picture to arrive.
const onStage = () => {
  const img = calm() || $('finish').open ? null : [...$('stage').querySelectorAll('.pic>img')].at(-1)
  return img?.complete ? { src: img.getAttribute('src'), at: img.getBoundingClientRect() } : null
}
// `picture` is where it was on the stage, i its step, `back` out of the film.
function land(picture, i, back) {
  const p = posOf(i)
  if (!picture || p < 0) return
  const frame = frames.get(order[p]), row = $('ticks').getBoundingClientRect(), { at, src } = picture
  // Where its frame will be, not where it is on its way there.
  const x = row.left + film.middle(p) - at.left - at.width / 2, y = row.top + frame.offsetTop + film.tall / 2 - at.top - at.height / 2, small = 'translate(' + x + 'px,' + y + 'px) scale(' + Math.min(film.wide / at.width, film.tall / at.height) + ')'
  const flight = el('span', { className: 'flight ' + (back ? '' : choice(steps[i])), ariaHidden: 'true' }, el('img', { src, alt: '', decoding: 'sync' }))
  Object.assign(flight.style, { left: at.left + 'px', top: at.top + 'px', width: at.width + 'px', height: at.height + 'px' })
  document.body.append(flight)
  flight.animate([{ transform: 'none', opacity: 1 }, { opacity: .9, offset: .8 }, { transform: small, opacity: .5 }], { duration: 340, easing: 'cubic-bezier(.4,0,.2,1)', direction: back ? 'reverse' : 'normal' }).onfinish = () => flight.remove()
  if (!back) frame.animate([{ transform: 'none' }, { transform: 'scale(1.18)' }, { transform: 'none' }], { delay: 280, duration: 240, easing: 'ease-out' })
}

// One press is one choice: the second half of a double click would decide on the next round, which nobody has seen yet.
let pressed = -1e4
const meant = (e) => {
  if (e.detail > 1 && e.timeStamp - pressed < 400) return false
  pressed = e.timeStamp
  return true
}
