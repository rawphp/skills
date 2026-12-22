// A long run and little time: the biggest changes first, one answer for the rest. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
const BIG = [2, 4, 5, 7, 9, 11, 13, 15], ROUNDS = 16
let browser, url, sha

// Sixteen rounds, then a fix. Seven repaint much of the screen. Round 2 paints as little as the others, but a later round rewrote its lines.
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun()
  sha = [base]
  for (let n = 1; n <= ROUNDS; n++) sha.push([2, 6].includes(n) ? commit('shared.txt', `line ${n}\n`, `round ${n}`) : commit(`${n}.txt`, 'x', `round ${n}`))
  sha.push(commit('fix.txt', 'x', 'fix: a small thing'))
  sha.forEach((s, n) => {
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    const at = Math.min(n, ROUNDS), paint = Array.from({ length: at }, (_, i) => i + 1).map((k) => BIG.includes(k) && k !== 2 ? [40, 40, 600, 300, BIG.indexOf(k) % 2 ? 20 : 180] : [20 + 56 * (k - 1), 520, 30, 30, 60])
    writeFileSync(join(loop, 'frames', s, 'home.png'), png(960, 600, ...paint))
  })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + sha.slice(1, ROUNDS + 1).map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit ${s}. Screens: home.\nNow it is new.\n`).join('\n'))
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(viewport = { width: 1280, height: 800 }) {
  const page = await (await browser.newContext({ viewport, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k) }
  const saved = () => page.evaluate(() => { const k = Object.keys(localStorage).find((k) => k.endsWith(':kept')).slice(0, -5); return { dropped: JSON.parse(localStorage[k]), kept: JSON.parse(localStorage[k + ':kept']).shas } })
  return { page, press, saved, title: () => page.locator('#side h2').textContent(), sum: () => page.locator('#dropsum').textContent() }
}
const titles = (list) => list.map((n) => 'Title ' + n)

test('the biggest rounds come first, and the rest wait in one list that nobody has answered yet', { skip }, async () => {
  const { page, press, saved, title, sum } = await open()
  assert.deepEqual(await page.locator('#side .story').first().locator('strong').allTextContents(), titles(BIG), 'round 2 for what a drop costs, the others for their size')
  await page.getByRole('button', { name: 'Start with the 8 biggest' }).click()
  const walk = []
  for (const _ of BIG) { walk.push(await title()); await press('k') }
  assert.deepEqual(walk, titles(BIG))
  assert.equal(await sum(), '8 of 17 decided')
  assert.deepEqual((await saved()).kept.sort(), BIG.map((n) => sha[n]).sort(), 'the rest is not kept until somebody says so')
  assert.equal(await page.locator('.rest .wall button').count(), 8, 'the others by their pictures')
  assert.match(await page.locator('.rest li').innerText(), /A small thing/)

  await page.locator('.rest .wall button', { hasText: 'Title 6' }).click()
  assert.equal(await title(), 'Title 6')
  assert.equal(await page.locator('#stage .pic').count(), 1, 'it opens with its picture, as any round')
  await press('d')
  assert.match(await page.locator('#keep').innerText(), /the other 8/)
  await press('k')
  assert.equal(await page.locator('#finish').isVisible(), true)
  const all = await saved()
  assert.deepEqual([all.dropped, all.kept.length], [[sha[6]], 16])
  await page.keyboard.press('Escape'); await press('u')
  assert.equal(await sum(), '9 of 17 decided', 'one Undo takes the one answer back')
  await page.context().close()
})

test('it goes on where it stopped, comes back to one that was skipped, and the whole run is one press away', { skip }, async () => {
  const { page, press, title, sum } = await open({ width: 390, height: 844 })
  await page.locator('#todo').click()
  await press('ArrowRight', 'k')
  assert.equal(await title(), 'Title 5')
  assert.equal(await sum(), '1 of the 8 biggest decided')
  await page.reload()
  assert.equal(await title(), 'Title 5')
  await page.evaluate(() => window.timelineLatest({ mark: 'newer', branch: 'ux/bold-loop', steps: [] }))
  await Promise.all([page.waitForNavigation(), page.locator('#live button').click()])
  assert.deepEqual([await title(), await sum()], ['Title 5', '1 of the 8 biggest decided'], 'also when the page was made again')
  await press('k', 'k', 'k', 'k', 'k', 'k')
  assert.equal(await title(), 'Title 2', 'the one skipped, before the rest')
  await press('k')
  assert.equal(await page.locator('.rest .wall button').count(), 8)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.locator('#whole').click(); await press('ArrowRight')
  assert.equal(await title(), 'Title 1')
  await press('k')
  assert.equal(await title(), 'Title 3', 'in the order of the run again')
  await page.context().close()
})

test('one screen on its own still has every round that changed it', { skip }, async () => {
  const { page, press, title } = await open()
  await page.locator('#todo').click()
  await page.locator('#views').selectOption('home')
  await press('Home', 'ArrowRight')
  assert.equal(await title(), 'Title 1')
  assert.equal(await page.locator('#stage .pic').count(), 1)
  await page.context().close()
})
