// The page in a real browser, opened from disk. Needs PLAYWRIGHT_DIR=<folder whose node_modules has playwright>.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser, url

// Four rounds, two fixed views: 1 changes Basket, 2 changes both, 3 neither (its own shot does), 4 nothing at all.
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun()
  const sha = [base, ...[1, 2, 3, 4].map((n) => commit(`${n}.txt`, 'x', `round ${n}`))]
  const block = [480, 300, 96, 60, 0], home = [png(960, 600), png(960, 600, block)], basket = [home[0], png(960, 600, [96, 60, 96, 60, 0]), png(960, 600, [96, 60, 96, 60, 90])]
  const frames = [[home[0], basket[0]], [home[0], basket[1]], [home[1], basket[2]], [home[1], basket[2]], [home[1], basket[2]]]
  frames.forEach(([h, b], i) => {
    mkdirSync(join(loop, 'frames', sha[i]), { recursive: true })
    writeFileSync(join(loop, 'frames', sha[i], 'home.png'), h); writeFileSync(join(loop, 'frames', sha[i], 'basket.png'), b)
  })
  writeFileSync(join(loop, 'shots/round-03-before.png'), png(480, 300)); writeFileSync(join(loop, 'shots/round-03-after.png'), png(480, 300, [48, 30, 48, 30, 0]))
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }, { id: 'basket', name: 'Basket' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + [1, 2, 3, 4].map((n) => `## ${n}: Round title ${n}\nCommit ${sha[n]}.\nWhat.\n`).join('\n'))
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(steps) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  for (let i = 0; i < steps; i++) await page.keyboard.press('ArrowRight')
  return page
}
const shown = (page) => page.locator('#views .shown').textContent()

test('each step opens on the view it changed, with the change outlined', { skip }, async () => {
  const page = await open(1)
  assert.equal(await shown(page), 'Basket')
  assert.deepEqual(await page.locator('#views .hit').allTextContents(), ['Basket'])
  const [mark, picture] = [await page.locator('.areas i').boundingBox(), await page.locator('#stage .shot img').boundingBox()]
  assert.ok(Math.abs((mark.x - picture.x) / picture.width - .1) < .01 && Math.abs((mark.y - picture.y) / picture.height - .1) < .01, 'the outline sits on the change')

  await page.keyboard.press('ArrowRight')
  assert.equal(await shown(page), 'Home')
  await page.keyboard.press('v')
  assert.equal(await shown(page), 'Basket')
  await page.keyboard.press('ArrowRight')
  assert.equal(await shown(page), "Each round's own shots", 'no fixed view shows round 3')
  assert.equal(await page.locator('.areas i').count(), 1)
  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('figcaption').textContent(), /No (view changed|screenshot)/)
  assert.equal(await page.locator('.areas i').count(), 0)
})

test('a picked view stays put until What changed is chosen again', { skip }, async () => {
  const page = await open(1)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  assert.equal(await shown(page), 'Home')
  assert.match(await page.locator('figcaption').textContent(), /did not change/)
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft')
  assert.equal(await shown(page), 'Home')
  await page.locator('#follow').click()
  assert.equal(await shown(page), 'Basket')
  await page.locator('#mark').uncheck()
  assert.equal(await page.locator('.areas').isVisible(), false)
})
