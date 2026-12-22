// --- a copy made to send (timeline.mjs --send): for somebody who did not run the loop ---
// Joined into timeline.js. It says what it is, leaves out what only the owner can weigh, and ends in a reply instead of a request to an agent.
const COMMIT = run.sent ? 'change' : 'commit'
const hello = () => [el('h2', { tabIndex: -1, textContent: 'What changed in ' + run.title }),
  el('p', { className: 'prose', textContent: 'An AI reworked this app on its own, one change at a time. Each change is a round, with pictures from before and after it.' }),
  el('p', { className: 'prose', textContent: 'Say Keep or Drop where you have a view. Finish then gives you a reply to send back. What you leave open stays in.' })]

// What goes back to whoever sent the copy: to be read by them, and then by their agent.
function reply() {
  const part = (name, list, what) => list.length ? ['', name + ':', ...list.flatMap((s) => ['- ' + label(s) + ': ' + s.title, ...(what ? inWords(s, what) : [])])] : []
  const out = toDecide.filter((s) => dropped.has(s.sha)), edits = toChange(), hashes = (list) => list.map((s) => s.sha.slice(0, 12)).join(' ')
  return ['My answers on ' + run.title,
    ...part('Drop', out, 'Why'), ...part('Change', edits, 'Change'), ...part('Keep', toDecide.filter((s) => kept.has(s.sha) && !edits.includes(s))), ...part('No answer, so it stays in', left().filter((s) => !edits.includes(s))),
    '', 'For Claude: these answer a sent copy of the bold-ux-loop run on branch ' + run.branch + '. Follow "Answers to a copy" in that skill\'s references/viewer.md.',
    ...(out.length ? ['Drop: ' + hashes(out)] : []), ...(edits.length ? ['Change: ' + hashes(edits)] : [])].join('\n')
}
