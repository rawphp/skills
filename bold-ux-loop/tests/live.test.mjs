// Following a run while it is still going: the page is open, and rounds land behind it. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser
before(async () => { if (!skip) browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' }) })
after(() => browser?.close())

// Every round adds a block to Home.
function grow({ repo, loop, base, sha, commit }, upTo, ...flags) {
  for (let n = sha.length; n <= upTo; n++) sha.push(commit(`${n}.txt`, 'x', `round ${n}`))
  sha.forEach((s, i) => {
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    writeFileSync(join(loop, 'frames', s, 'home.png'), png(960, 600, ...Array.from({ length: i }, (_, k) => [40 + k * 140, 60, 96, 60, 0])))
  })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + sha.slice(1).map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit ${s}.\nWhat.\n`).join('\n'))
  const built = node('timeline.mjs', loop, ...flags)
  assert.equal(built.status, 0, built.stderr + built.stdout)
}
async function open(run) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(pathToFileURL(join(run.loop, 'timeline.html')).href)
  // As if the person went to another tab, and came back.
  const away = (hidden) => page.evaluate((hidden) => { Object.defineProperty(document, 'hidden', { value: hidden, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, hidden)
  return { page, away, title: page.locator('#side h2'), news: page.locator('#live') }
}
const start = (upTo, ...how) => { const run = makeRun(...how); run.sha = [run.base]; grow(run, upTo); return run }

test('a round that lands is offered while you look, and never takes the page from under you', { skip }, async () => {
  const run = start(3, { going: true }), { page, title, news } = await open(run), look = () => page.evaluate(() => dispatchEvent(new Event('focus')))
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('k')
  await page.keyboard.press('b')
  assert.equal(await news.isVisible(), false, 'nothing to say')

  grow(run, 4)
  await page.locator('#words').fill('Bigger')
  await look()
  await page.waitForFunction(() => document.title.startsWith('(1)'))
  assert.equal(await page.locator('#words').inputValue(), 'Bigger')
  await page.keyboard.press('Enter')
  assert.match(await news.innerText(), /Round 4 is in[^]*Title 4/)
  assert.equal(await title.textContent(), 'Title 2', 'you stay where you are')

  await news.locator('button').click()
  await page.locator('#side h2', { hasText: 'Title 4' }).waitFor()
  assert.match(await page.locator('#dropsum').textContent(), /1 of 4/)
  assert.doesNotMatch(await page.title(), /^\(/)
  await page.keyboard.press('u')
  assert.equal(await title.textContent(), 'Title 1', 'Undo reaches back over the update')
  await page.context().close()
})

test('a page left in the background brings itself up to date and keeps your place', { skip }, async () => {
  const run = start(3, { going: true }), { page, away, title, news } = await open(run)
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('k'); await page.keyboard.press('b')
  await away(true)
  grow(run, 5)
  const loaded = page.waitForEvent('load')
  await away(false)
  await loaded
  assert.equal(await title.textContent(), 'Title 2')
  assert.equal(await page.locator('#stage').evaluate((e) => e.cut), 1, 'the picture from before is still the one on show')
  assert.match(await news.innerText(), /2 new rounds are in/)
  assert.match(await page.title(), /^\(2\) /)
  await news.locator('button').click()
  assert.equal(await title.textContent(), 'Title 4')
  assert.match(await page.title(), /^\(1\) /, 'one of them has been seen')
  await page.context().close()
})

test('up to date in a run that is going: the page waits with you, and the next round opens by itself', { skip }, async () => {
  const run = start(2, { going: true }), { page, away, title, news } = await open(run), finish = page.locator('#finish')
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('k'); await page.keyboard.press('d')
  assert.equal(await finish.isVisible(), false, 'the end of what there is so far is not the end of the run')
  assert.match(await news.innerText(), /Up to date[^]*Round 2 landed/)
  await page.locator('#done').click()
  assert.match(await finish.innerText(), /may still be going/)
  await page.keyboard.press('Escape')
  await page.reload()
  assert.equal(await finish.isVisible(), false)
  assert.match(await news.innerText(), /Up to date/)

  await away(true)
  grow(run, 3)
  const loaded = page.waitForEvent('load')
  await away(false)
  await loaded
  assert.equal(await title.textContent(), 'Title 3')
  await page.keyboard.press('k')
  assert.match(await news.innerText(), /Up to date/)
  await page.context().close()

  // Before the first round there is nothing to lose, so the run just begins.
  const fresh = start(0, { going: true }), first = await open(fresh)
  assert.match(await first.title.textContent(), /No rounds yet/)
  grow(fresh, 1)
  await first.page.evaluate(() => dispatchEvent(new Event('focus')))
  await first.page.locator('#side h2', { hasText: '1 round changed' }).waitFor()
  await first.page.context().close()
})

test('a run that has ended is complete at once, for an open page too, and a later build remembers it', { skip }, async () => {
  const run = start(2, { going: true }), { page, away, news } = await open(run), finish = page.locator('#finish')
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('k'); await page.keyboard.press('k')
  assert.match(await news.innerText(), /Up to date/)
  await away(true)
  grow(run, 2, '--done')
  const loaded = page.waitForEvent('load')
  await away(false)
  await loaded
  await finish.waitFor()
  assert.doesNotMatch(await finish.innerText(), /may still be going/)
  await page.keyboard.press('Escape')
  assert.equal(await news.isVisible(), false)

  grow(run, 2)
  await page.reload()
  await finish.waitFor()
  grow(run, 3) // it went on after all
  await page.reload()
  await page.locator('#side h2', { hasText: 'Title 3' }).waitFor()
  await page.keyboard.press('k')
  assert.match(await news.innerText(), /Up to date/)
  await page.context().close()
})
