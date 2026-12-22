// What the page says when it opens, before anybody has judged a round. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { decode } from '../scripts/changes.mjs'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser
before(async () => { if (!skip) browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' }) })
after(() => browser?.close())

// Home never changes. Round 1 paints a block on Basket, 2 adds one on the right, 3 changes that one.
const basket = [[], [[96, 60, 96, 60, 0]], [[96, 60, 96, 60, 0], [700, 60, 96, 60, 0]], [[96, 60, 96, 60, 0], [700, 60, 96, 60, 90]]]
function grow({ repo, loop, base, sha, commit }, upTo) {
  for (let n = sha.length; n <= upTo; n++) sha.push(commit(`${n}.txt`, 'x', `round ${n}`))
  sha.forEach((s, i) => {
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    writeFileSync(join(loop, 'frames', s, 'home.png'), png(960, 600)); writeFileSync(join(loop, 'frames', s, 'basket.png'), png(960, 600, ...basket[i]))
  })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }, { id: 'basket', name: 'Basket' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + sha.slice(1).map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit ${s}.\nWhat.\n`).join('\n'))
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
}

test('the page opens on what the run did, and says what landed since the last visit', { skip }, async () => {
  const run = makeRun()
  run.sha = [run.base]
  grow(run, 0)
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(pathToFileURL(join(run.loop, 'timeline.html')).href)
  const side = page.locator('#side'), rows = side.locator('.told-round'), fresh = side.locator('.told-round.new strong')
  assert.match(await side.innerText(), /No rounds yet/)
  assert.equal(await page.locator('footer').isVisible(), false, 'no controls that do nothing')

  grow(run, 2)
  await page.reload()
  assert.match(await side.locator('h2').textContent(), /2 rounds changed 1 of 2 screens/)
  assert.deepEqual(await rows.locator('strong').allTextContents(), ['Title 1', 'Title 2'])
  // Basket, although Home is first in the list: the start left of the divider, the newest picture right of it.
  const box = await page.locator('#stage .shot').boundingBox()
  const light = async (x) => decode(await page.screenshot({ clip: { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * .15), width: 2, height: 2 } })).px[0]
  assert.deepEqual([await light(.15), await light(.78)], [255, 0])
  await page.keyboard.press('b')
  assert.equal(await light(.78), 255, 'B shows all of the start')

  await rows.filter({ hasText: 'Title 1' }).click()
  assert.match(await side.locator('h2').textContent(), /Title 1/)
  grow(run, 3)
  await page.reload()
  assert.match(await side.innerText(), /1 new round since you were last here/)
  assert.deepEqual(await fresh.allTextContents(), ['Title 3'], 'rounds you were shown before are not new, looked at or not')
  await page.reload()
  assert.deepEqual(await fresh.allTextContents(), ['Title 3'], 'still new until you have been there')
  await fresh.click()
  await page.reload()
  assert.equal(await fresh.count(), 0)

  await page.keyboard.press('ArrowRight'); await page.keyboard.press('k')
  await page.keyboard.press('Home')
  assert.match(await rows.first().getAttribute('aria-label'), /kept/i, 'the list shows what is decided')
  await page.context().close()
})
