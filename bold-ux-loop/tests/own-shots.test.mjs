// A run without fixed views, and the pictures each round took itself. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { decode } from '../scripts/changes.mjs'
import { data, makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser, url, loop
const block = [480, 300, 96, 60, 0]

// Round 1 has a pair, a phone pair, a light one, a clip, and words for some of them. Round 2 has one pair, round 3 only an after.
before(async () => {
  if (skip) return
  const run = makeRun(), sha = [1, 2, 3].map((n) => run.commit(`${n}.txt`, 'x', `round ${n}`))
  loop = run.loop
  const shots = {
    '01-before': png(960, 600), '01-after': png(960, 600, block), '01-after-light': png(960, 600, [0, 0, 960, 600, 200]),
    '01-before-phone': png(390, 800), '01-after-phone': png(390, 800, [40, 100, 90, 60, 0]), '02-before': png(960, 600), '02-after': png(960, 600, [480, 300, 96, 60, 40]), '03-after': png(960, 600, [480, 300, 96, 60, 90]),
  }
  for (const [name, bytes] of Object.entries(shots)) writeFileSync(join(loop, 'shots', `round-${name}.png`), bytes)
  writeFileSync(join(loop, 'shots/round-01-motion.webm'), 'not a real clip')
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + sha.map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit \`${s}\`.\nWhat.\n${i ? '' : 'Shots: `round-01-before.png` (the list (long) as it was), `round-01-after.png` (`Total` on top), `round-01-after-phone.png` (at 390).\n'}`).join('\n'))
  const built = node('timeline.mjs', loop, '--repo', run.repo, '--branch', 'ux/bold-loop')
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(viewport = { width: 1280, height: 800 }) {
  const page = await (await browser.newContext({ viewport, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  return page
}
const title = (page) => page.locator('#side h2').textContent()
async function light(page, box, x, y) {
  const { px } = decode(await page.screenshot({ clip: { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y), width: 2, height: 2 } }))
  return px[0]
}

test('a run without fixed views opens on every round in one picture, before and after', { skip }, async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await open(viewport), all = page.locator('#stage .wall button')
    assert.deepEqual(await all.evaluateAll((list) => list.map((b) => b.getAttribute('aria-label'))), ['Round 1: Title 1', 'Round 2: Title 2', 'Round 3: Title 3'])
    const stage = await page.locator('#stage').boundingBox(), last = await all.last().boundingBox()
    assert.ok(last.x + last.width <= stage.x + stage.width && last.y + last.height <= stage.y + stage.height, 'all of it shows without scrolling')
    await page.waitForFunction(() => document.querySelectorAll('.wall canvas').length === 5) // round 3 has no picture from before
    const cut = await all.first().locator('.close').boundingBox()
    assert.equal(await light(page, cut, .5, .5), 0, 'cut to the place the round changed')
    await page.keyboard.press('b')
    assert.equal(await light(page, cut, .5, .5), 255)
    await all.nth(1).click()
    assert.equal(await title(page), 'Title 2')
    await page.context().close()
  }
})

test("a round's own shots stand beside the picture and open in its place, each with its own before and words", { skip }, async () => {
  const page = await open(), set = page.locator('#set button'), names = () => set.locator('.name').allTextContents()
  const on = () => page.locator('#set [aria-current=true] .name').textContent(), says = () => page.locator('#stage figcaption .says-now:visible, #stage figcaption .says-was:visible').innerText()
  await page.keyboard.press('ArrowRight')
  assert.deepEqual(await names(), ['Main', 'Phone', 'Light', 'Motion'], 'the before pictures belong to their pair')
  assert.equal(await on(), 'Main')
  assert.equal(await says(), 'Total on top')
  const keep = await page.locator('#keep').boundingBox(), swap = await page.locator('.swap').boundingBox()
  await page.keyboard.press('b')
  assert.equal(await says(), 'The list (long) as it was', 'the words go with the picture')

  await set.nth(1).click()
  const box = await page.locator('#stage .shot').boundingBox()
  assert.ok(box.height > 500 && box.height > box.width * 2, 'the phone picture, large')
  assert.equal(await page.locator('#stage .new i').count(), 1, 'its change is outlined')
  assert.equal(await light(page, box, .2, .16), 0)
  await page.keyboard.press('b')
  assert.equal(await light(page, box, .2, .16), 255, 'its own picture from before')
  await page.keyboard.press('v')
  assert.equal(await on(), 'Light')
  assert.equal(await page.locator('#stage .swap').count(), 0, 'no before was taken in light')
  await page.keyboard.press('v')
  assert.equal(await page.locator('#stage video').count(), 1)

  await page.keyboard.press('ArrowRight')
  assert.equal(await title(page), 'Title 2')
  assert.equal(await set.count(), 0, 'one picture needs no choice')
  assert.equal(await page.locator('#stage .new i').count(), 1, 'back on the picture that tells most')
  assert.deepEqual([await page.locator('#keep').boundingBox(), await page.locator('.swap').boundingBox()], [keep, swap], 'nothing jumps when a round has no more pictures')
  await page.context().close()

  const phone = await open({ width: 390, height: 844 })
  await phone.keyboard.press('ArrowRight')
  await phone.locator('#set button').nth(2).click()
  assert.equal(await phone.locator('#set [aria-current=true] .name').textContent(), 'Light')
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390)
  await phone.context().close()
})
