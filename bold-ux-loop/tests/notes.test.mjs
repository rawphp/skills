import { test } from 'node:test'
import assert from 'node:assert/strict'
import { digest } from '../scripts/notes.mjs'

test('what is new leads, the old state is the why, and how it was built is left out', () => {
  assert.deepEqual(digest('The basket was a table with nine columns, so the total sat off screen. It opened on the oldest order. Now the total stays at the top (see `Basket.swift`. Really). Each row is one line. Logic in `BasketTotals` (12 tests).\nDemo data: added 40 orders. Now reseeded.'), {
    now: ['Now the total stays at the top (see `Basket.swift`. Really).', 'Each row is one line.'],
    why: ['The basket was a table with nine columns, so the total sat off screen.', 'It opened on the oldest order.'],
    fixed: [],
  })
})

test('a round that starts with its question, never says now, and fixes a bug on the way', () => {
  assert.deepEqual(digest('Answers "What is late?" and "Who is waiting?". Before, a late order looked like any other.\nPress L to open a list of late orders. A mark on each says how late (this was never shown). "Late today? Call them" is on each row.\nBug found and fixed on the way: a paid order was sent twice. No new requests. Code: `late.ts`.'), {
    now: ['Press L to open a list of late orders.', 'A mark on each says how late (this was never shown).', '"Late today? Call them" is on each row.'],
    why: ['Before, a late order looked like any other.', 'Answers "What is late?" and "Who is waiting?".'],
    fixed: ['A paid order was sent twice.'],
  })
})

test('lines wrapped by hand are one text, a very long sentence is cut at a semicolon and says so, and the first lines do when nothing else fits', () => {
  assert.deepEqual(digest('Search now sits at the\ntop of every page.\n- It keeps your words.').now, ['Search now sits at the top of every page.', 'It keeps your words.'])
  const long = 'x'.repeat(150)
  assert.deepEqual(digest(`Now \`a; b\` ${long}; ${long}; ${long}.`).now, [`Now \`a; b\` ${long};`, `${long} …`])
  assert.deepEqual(digest('The list was red.').now, ['The list was red.'])
  assert.deepEqual(digest('Code: `late.ts`.').now, ['Code: `late.ts`.'])
  assert.deepEqual(digest(''), { now: [], why: [], fixed: [] })
})
