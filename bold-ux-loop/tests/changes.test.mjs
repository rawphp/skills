// New, gone and moved told apart, on made-up pictures. Places are shares of the picture.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, decode } from '../scripts/changes.mjs'
import { lines, png } from './made-up.mjs'

const W = 960, H = 600
const differ = (a, b, tall = [H, H]) => compare(decode(png(W, tall[0], ...a)), decode(png(W, tall[1], ...b)))
// Within two cells (20 px) of a place given in pixels.
const at = (box, [x, y, w, h], tall = H) => {
  const got = [box[0] * W, box[1] * tall, (box[0] + box[2]) * W, (box[1] + box[3]) * tall]
  ;[x, y, x + w, y + h].forEach((v, i) => assert.ok(Math.abs(got[i] - v) <= 20, `${got.map(Math.round)} is not at ${[x, y, x + w, y + h]}`))
}
const list = (y) => [...lines(1, 100, y, 400, 4), ...lines(2, 100, y + 100, 400, 4)]

test('something slipped in above a list is new; the list only moved', () => {
  const found = differ(list(100), [...lines(3, 100, 100, 400, 3), ...list(190)])
  assert.equal(found.boxes.length, 1); at(found.boxes[0], [100, 100, 400, 60])
  assert.equal(found.gone.length, 0)
  const [, , , , dx, dy] = found.moved[0]
  assert.deepEqual([Math.round(dx * W), Math.round(dy * H)], [0, 90])
})

test('something taken out is gone, and what closed the hole is not new', () => {
  const found = differ([...lines(3, 100, 100, 400, 3), ...list(190)], list(100))
  assert.equal(found.boxes.length, 0)
  assert.equal(found.gone.length, 1); at(found.gone[0], [100, 100, 400, 60])
})

test('text put in place of other text is a change there, not something gone', () => {
  const found = differ([...lines(3, 100, 100, 200, 2), ...list(200)], [...lines(4, 100, 100, 200, 2), ...list(200)])
  assert.equal(found.boxes.length, 1); at(found.boxes[0], [100, 100, 200, 40])
  assert.equal(found.gone.length, 0)
  assert.equal(found.was.length, 1)
})

test('what slides past the bottom edge is not gone, and what slides in is not new', () => {
  const short = list(400), long = list(490) // the last lines of `long` no longer fit
  const down = differ(short, [...lines(3, 100, 400, 400, 3), ...long])
  assert.deepEqual([down.boxes.length, down.gone.length], [1, 0])
  const up = differ([...lines(3, 100, 400, 400, 3), ...long], short)
  assert.deepEqual([up.boxes.length, up.gone.length], [0, 1])
})

test('a page that got longer or shorter, a plain block, and a new colour', () => {
  const longer = differ(list(100), [...list(100), ...lines(3, 100, 640, 400, 3)], [H, 800])
  assert.equal(longer.boxes.length, 1); at(longer.boxes[0], [100, 640, 400, 60], 800)
  const shorter = differ([...list(100), ...lines(3, 100, 640, 400, 3)], list(100), [800, H])
  assert.deepEqual([shorter.boxes.length, shorter.gone.length], [0, 1])
  for (const [a, b] of [[[], [[200, 200, 100, 50, 0]]], [[[200, 200, 100, 50, 0]], [[200, 200, 100, 50, 120]]]]) {
    const found = differ(a, b)
    assert.equal(found.boxes.length, 1); at(found.boxes[0], [200, 200, 100, 50])
  }
})
