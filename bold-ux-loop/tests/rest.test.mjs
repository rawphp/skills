// Commits that changed nothing in the pictures: one stop after the rounds, one answer. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser, url, sha

// Round 1, a fix, round 2, a test, a round nobody took a picture of, a merge, an extra commit that does change the picture, a doc.
before(async () => {
  if (skip) return
  const { repo, loop, commit, git, base } = makeRun()
  mkdirSync(join(repo, 'AppUITests'))
  const one = commit('1.txt', 'x', 'round 1'), fix = commit('1.txt', 'y', 'fix(app): the total is right\n\nTwo tills rounded\nit differently.\n\nCo-Authored-By: A <a@example.test>')
  const two = commit('2.txt', 'x', 'round 2'), tested = commit('AppUITests/a.swift', 'x', 'test: totals'), three = commit('3.txt', 'x', 'round 3')
  git('switch', '-qc', 'side', base); commit('side.txt', 'x', 'aside'); git('switch', '-q', 'ux/bold-loop'); git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
  const seen = commit('4.txt', 'x', 'feat: a wider bar'), doc = commit('docs/a.md', 'x', 'docs: say how')
  sha = { one, fix, two, tested, three, seen, doc }
  const block = (n) => png(960, 600, [96 * n, 60, 90, 60, 0]), shots = [[base, png(960, 600)], [one, block(1)], [fix, block(1)], [two, block(2)], [tested, block(2)], [seen, block(3)], [doc, block(3)]]
  for (const [s, picture] of shots) { mkdirSync(join(loop, 'frames', s), { recursive: true }); writeFileSync(join(loop, 'frames', s, 'home.png'), picture) }
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + [one, two, three].map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit ${s}. Screens: home.\nNow it is new.\n`).join('\n'))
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

test('the rounds come first without a break, then one answer for every commit no picture shows', { skip }, async () => {
  const { page, press, saved, title, sum } = await open(), walk = []
  for (let i = 0; i < 5; i++) { await press('ArrowRight'); walk.push(await title()) }
  assert.deepEqual(walk, ['Title 1', 'Title 2', 'Title 3', 'A wider bar', '3 commits no picture shows'], 'a commit that shows in a picture keeps its place')
  assert.deepEqual(await page.locator('.rest strong').allTextContents(), ['The total is right', 'Totals', 'Say how', 'Merge side'])
  assert.deepEqual(await page.locator('.rest h3').allTextContents(), ["In the app's code", 'Only tests and docs', 'Nothing to decide'])
  assert.equal(await page.locator('#stage .pic').count(), 0, 'no old picture beside them')
  assert.equal(await sum(), '0 of 7 decided', 'going there decides nothing')

  await press('Home', 'ArrowRight', 'k')
  assert.equal(await title(), 'Title 2', 'the next to decide is a round, not the fix after it')
  await press('k', 'k', 'k')
  assert.equal(await title(), '3 commits no picture shows')
  assert.equal(await sum(), '4 of 7 decided')
  await press('k')
  assert.deepEqual((await saved()).kept.sort(), Object.values(sha).sort())
  assert.equal(await page.locator('#finish').isVisible(), true)
  await page.keyboard.press('Escape'); await press('u')
  assert.equal(await sum(), '4 of 7 decided', 'one Undo takes the one answer back')
  assert.equal(await title(), '3 commits no picture shows')
  await page.context().close()
})

test('one of them can be read and dropped alone, and the answer for the rest leaves it be', { skip }, async () => {
  const { page, press, saved, title } = await open()
  await page.locator('#side').getByRole('button', { name: '3 commits no picture shows' }).click() // from the opening, by the same name
  await page.locator('.rest button').first().click()
  assert.equal(await title(), 'The total is right')
  assert.match(await page.locator('#side').innerText(), /Two tills rounded it differently\./)
  assert.doesNotMatch(await page.locator('#side').innerText(), /Co-Authored/)
  await press('d')
  assert.equal(await title(), '3 commits no picture shows', 'back to what is left of them')
  assert.match(await page.locator('#keep').innerText(), /the other 2/)
  await press('k')
  assert.deepEqual(await saved(), { dropped: [sha.fix], kept: [sha.tested, sha.doc] })
  assert.equal(await title(), 'Title 1', 'on to the rounds that were skipped')
  await press('End')
  assert.equal(await page.locator('#keep').isVisible(), false, 'with two answers there is none to change for all')
  assert.match(await page.locator('#nothing').innerText(), /2 kept, 1 dropped/)
  await page.reload()
  assert.equal(await title(), 'Title 1')
  await page.context().close()
})

test('a round without a picture says so, and shows an older one only when asked', { skip }, async () => {
  const { page, press } = await open({ width: 390, height: 844 })
  await press('ArrowRight', 'ArrowRight', 'ArrowRight')
  assert.equal(await page.locator('#stage .pic').count(), 0)
  assert.equal(await page.locator('#keep').isVisible(), true, 'it is still a round to judge')
  await page.getByRole('button', { name: 'Show the app at round 2' }).click()
  assert.equal(await page.locator('#stage .pic').count(), 1)
  await press('End')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  const list = await page.locator('.rest').boundingBox(), side = await page.locator('#side').boundingBox()
  assert.ok(list.height > 200 && list.y + list.height <= side.y + 1, 'the list has the room, above the words')
  await page.context().close()
})
