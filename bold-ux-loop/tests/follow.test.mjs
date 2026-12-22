// One screen, watched from the start to now. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { decode } from '../scripts/changes.mjs'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser, url

// Home is painted anew at rounds 2, 4 and 5, Menu at 1 and 3. Late is first shot at round 3 and changes at 6. Each has one block, darker or lighter.
const HOME = [250, 250, 200, 200, 120, 0, 0], MENU = [250, 180, 180, 90, 90, 90, 90], LATE = [, , , 200, 200, 200, 60]
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun(), sha = [base, ...[1, 2, 3, 4, 5, 6].map((n) => commit(`${n}.txt`, 'x', `round ${n}`))]
  sha.forEach((s, n) => {
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    for (const [id, tones] of Object.entries({ home: HOME, menu: MENU, late: LATE })) if (tones[n] !== undefined) writeFileSync(join(loop, 'frames', s, id + '.png'), png(960, 600, [96, 60, 768, 480, tones[n]]))
  })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }, { id: 'menu', name: 'Menu' }, { id: 'late', name: 'Late' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + sha.slice(1).map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit ${s}.\nWhat.\n`).join('\n'))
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
  const button = (name) => page.getByRole('button', { name, exact: true })
  return { page, button, title: () => page.locator('#side h2').textContent(), press: (...keys) => keys.reduce((p, k) => p.then(() => page.keyboard.press(k)), Promise.resolve()) }
}
// How light the picture is, at a place given as shares of it.
async function light(page, x, y = .3) {
  const box = await page.locator('#stage .shot').last().boundingBox()
  return decode(await page.screenshot({ clip: { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y), width: 2, height: 2 } })).px[0]
}

test('Play goes through what the list says: one screen past the rounds that left it alone, or every round', { skip }, async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { page, button, title } = await open(viewport), list = page.locator('#views')
    await page.evaluate(() => { window.seen = []; new MutationObserver(() => { const now = document.querySelector('#side h2').textContent; if (window.seen.at(-1) !== now) window.seen.push(now) }).observe(document.querySelector('#side'), { childList: true }) })
    await list.selectOption('home')
    assert.equal(await page.locator('#ticks .frame').count(), 4)
    await button('Play').click()
    assert.equal(await button('Pause').count(), 1)
    await button('Play').waitFor({ timeout: 15000 })
    assert.deepEqual(await page.evaluate(() => window.seen), ['Home', 'Title 2', 'Title 4', 'Title 5'])
    assert.equal(await light(page, .5), 0)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width)
    await button('Whole run').click()
    assert.equal(await page.locator('#ticks .frame').count(), 7)
    assert.equal(await list.inputValue(), '')
    await button('Play').click()
    await page.locator('#side h2', { hasText: 'Title 1' }).waitFor({ timeout: 5000 })
    await page.keyboard.press('ArrowRight')
    assert.equal(await title(), 'Title 2', 'a key takes over')
    assert.equal(await button('Pause').count(), 0)
    await page.context().close()
  }
})

test('one screen has only its own moments, starts with now beside it, and gives way to all of them at the same step', { skip }, async () => {
  const { page, title, press } = await open(), list = page.locator('#views')
  await press('ArrowRight', 'ArrowRight')
  await list.selectOption('home')
  assert.equal(await title(), 'Title 2', 'you stay where you were')
  await page.locator('#views').blur()
  await press('ArrowRight')
  assert.equal(await title(), 'Title 4')
  const near = async (x, tone) => { const is = await light(page, x); assert.ok(Math.abs(is - tone) < 6, `${is} at ${x}, not ${tone}`) }
  await press('Home')
  await near(.15, 250); await near(.85, 0)

  await list.selectOption('late')
  assert.equal(await title(), 'Title 3', 'a screen begins where it was first shot')
  await page.locator('#views').blur()
  await press('ArrowRight')
  assert.equal(await title(), 'Title 6')
  await list.selectOption('')
  assert.equal(await title(), 'Title 6')
  await page.locator('#views').blur()
  await press('ArrowLeft')
  assert.equal(await title(), 'Title 5')
  await page.context().close()
})

test('a decision made while following a screen is about that round, and what is left elsewhere is still reached', { skip }, async () => {
  const { page, title, press } = await open()
  await page.locator('#views').selectOption('menu')
  assert.match(await page.locator('#side').innerText(), /Rounds 2 and 4 to 6 left it as it was/)
  await press('ArrowRight', 'k')
  assert.equal(await title(), 'Title 3', 'the next one of this screen')
  await press('d')
  assert.equal(await title(), 'Title 4', 'then the rounds that did not touch it, with every screen again')
  assert.equal(await page.locator('#ticks .frame').count(), 7)
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ticks .frame')].map((f) => /kept/.test(f.className) ? 'k' : /dropped/.test(f.className) ? 'd' : '-').join('')), '-k-d---')
  await page.context().close()
})
