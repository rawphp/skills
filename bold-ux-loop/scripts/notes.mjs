// Sorts the notes of a round into what is new, why, and what it fixed on the way. The words stay the round's own:
// sentences are picked, never rewritten. How it was built stays in the full notes.

// Cut where `end` matches, but never inside `code`, (brackets) or "quotes".
const STOP = /^[.?!]+["”’)]*[.]?(?=\s+["“‘`#⌘⌥\p{Lu}\d])/u
function cut(text, end) {
  const out = [], paired = text.split('"').length % 2 === 1
  let from = 0, depth = 0, code = false, quote = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '`') code = !code
    else if (code) continue
    else if (c === '(') depth++
    else if (c === ')') depth = Math.max(0, depth - 1)
    else if (c === '"' && paired) quote = !quote
    // A quote may end with the sentence: "Is it late?". Before that, a full stop is part of what is quoted.
    const hit = !depth && text.slice(i).match(end)?.[0]
    if (!hit || (quote && !hit.includes('"'))) continue
    out.push(text.slice(from, i + hit.length))
    from = i + hit.length; i = from - 1
    if (hit.includes('"')) quote = false
  }
  return [...out, text.slice(from)].map((s) => s.trim()).filter(Boolean)
}

// Lines wrapped by hand belong together; a list item or a finished sentence starts a new paragraph.
function paragraphs(text) {
  const out = []
  let open = false
  for (const line of text.replaceAll('**', '').split('\n')) {
    const item = /^\s*([-*•]|#+|\d+[.)])\s+/, words = line.replace(item, '').trim()
    if (words && open && !item.test(line)) out[out.length - 1] += ' ' + words
    else if (words) out.push(words)
    open = !!words && !/[.?!:]["”’)`]*$/.test(words)
  }
  return out
}

// What is said aside, or is only a name, does not tell what a sentence is about.
const bare = (s) => s.replace(/`[^`]*`/g, 'x').replace(/["“][^"”]*["”]/g, 'x').replace(/\([^()]*\)/g, '')
const LABEL = /^(logic|code|demo data|fleet data|test data|gate|tests?|server|needs a frame|spec|guide|docs|new ids?|kept ids?|removed ids?|ids?|removed)\b[^.:]{0,30}:/i
const BUILT = /^(the )?logic\b|\bADR \d|\b\d+ (new )?tests?\b|\btests? (that|which) pinned\b|\bids?\b.{0,20}\b(kept|unchanged|removed)\b|\bidentifiers?\b|^no (new|other|load|server|identifier|change)\b|^the .{0,40}\bshots use\b|\b(guide|feature.map|spec)\b.*\bupdated\b/i
const FIXED = /^(also fixed(?: on the way)?|bugs?\b[^:.]{0,40}\bfixed(?: on the way)?|fixed(?: on the way)?|flaky test[^:.]*)\s*:\s*/i
const PAST = /^(before|until (now|this)|previously)\b|\bused to\b|\b(was|were|had|did|could|meant|said|read|went|took|sat|put|gave|stood|kept|ran|hid)\b|^.{0,60}\b(?!need)[a-z]{2,}ed\b/i
const NOW = /^now\b|(?<!\b(right|with|until|by|from|than) )\bnow\b(?!,)/i

const enough = (list, most) => { // whole sentences, up to about this many characters, and always one
  let size = 0
  const out = list.filter((s, i) => (size += s.length) <= most || !i)
  return out.map((s, i) => i === out.length - 1 ? s.replace(/;$/, ' …') : s)
}
// A sentence as long as a paragraph is read piece by piece.
const pieces = (s) => s.length > 260 ? cut(s, /^;(?=\s)/) : [s]

export function digest(text) {
  const now = [], was = [], asks = [], fixed = [], all = []
  let started = false // the old state comes first; after the first new thing, the past tense is only an aside
  for (const p of paragraphs(text)) {
    const list = cut(p, STOP), turn = list.findIndex((s) => /^now\b/i.test(s))
    let into = null // a label holds for the rest of its paragraph
    list.forEach((s, i) => {
      const plain = bare(s), fix = s.match(FIXED)
      all.push(s)
      if (LABEL.test(s)) into = 'built'
      else if (fix) { into = 'fixed'; const rest = s.slice(fix[0].length); if (!/^flaky/i.test(s)) fixed.push(rest[0].toUpperCase() + rest.slice(1)); return }
      if (into || BUILT.test(plain) || plain.split(/\s+/).length < 3) return
      if (/^answers\b/i.test(s)) asks.push(s)
      else if (/^before\b|\bused to\b/i.test(plain) || (!started && (i < turn || (!NOW.test(plain) && PAST.test(plain))))) was.push(s)
      else { started = true; now.push(s) }
    })
  }
  if (!now.length) return { now: enough(was.length ? was : all, 360), why: was.length ? asks : [], fixed }
  return { now: enough(now.flatMap(pieces), 360), why: [...enough(was.flatMap(pieces), 300), ...asks], fixed: fixed.slice(0, 2) }
}
