// The whole review by the keys alone, and what a screen reader is told on the way. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let chromium, browser, url

// Round 1 changes Home at the top left and Menu at the bottom right, round 2 only Home; a test comes after them.
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun(), sha = [base, ...[1, 2].map((n) => commit(`${n}.txt`, 'x', `round ${n}`))]
  const a = [60, 40, 90, 60, 0], b = [800, 500, 90, 60, 0], c = [440, 270, 90, 60, 0]
  ;[[[], []], [[a], [b]], [[a, c], [b]]].forEach(([home, menu], n) => {
    mkdirSync(join(loop, 'frames', sha[n]), { recursive: true })
    writeFileSync(join(loop, 'frames', sha[n], 'home.png'), png(960, 600, ...home)); writeFileSync(join(loop, 'frames', sha[n], 'menu.png'), png(960, 600, ...menu))
  })
  commit('a.test.mjs', 'x', 'test: totals')
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }, { id: 'menu', name: 'Menu' }] }`)
  const why = 'Before, the total was off screen and somebody at the till had to scroll down to see it. '
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + [1, 2].map((n) => `## ${n}: Title ${n}\nCommit ${sha[n]}. Screens: home.\n${why.repeat(3)}\nNow \`home\` shows total ${n}.\n`).join('\n'))
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  chromium = createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium
  browser = await chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(viewport = { width: 1280, height: 800 }, from = browser) {
  const page = await (await from.newContext({ viewport, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  return { page, press: async (...keys) => { for (const k of keys) await page.keyboard.press(k) }, said: () => page.locator('#say').textContent(),
    title: () => page.locator('#side h2').textContent(), focus: () => page.evaluate(() => { const e = document.activeElement; return e.id || e.tagName }) }
}

test('the space bar alone goes through every picture of every round, up to Finish, and decides nothing', { skip }, async () => {
  const { page, press, title } = await open({ width: 1280, height: 1000 }), walk = []
  await press('ArrowRight')
  for (let i = 0; i < 20 && !await page.locator('#finish').isVisible(); i++) {
    const was = await page.locator('#stage').evaluate((s) => s.cut === 1 ? 'before' : 'after'), hint = await page.locator('#ahead').innerText()
    walk.push([await title(), await page.locator('#stage .pic>img').count() ? (await page.locator('#stage .pic>img').first().getAttribute('alt')).split(',')[0] + ' ' + was : 'list', hint.replace(/^Space\s*/, '')])
    await press(' ')
  }
  assert.deepEqual(walk, [
    ['Title 1', 'Home after', 'Before'], ['Title 1', 'Home before', 'After'], ['Title 1', 'Home after', 'Menu'], ['Title 1', 'Menu after', 'Round 2'],
    ['Title 2', 'Home after', 'Before'], ['Title 2', 'Home before', 'After'], ['Title 2', 'Home after', '1 commit no picture shows'], ['1 commit no picture shows', 'list', 'Finish']])
  assert.match(await page.locator('#finish h2').innerText(), /Nothing decided yet/)
  await page.context().close()
})

test('each move says what is new and where in the picture, and the focus is never lost', { skip }, async () => {
  const { page, press, said, focus } = await open()
  await press('n')
  assert.equal(await focus(), 'H2', 'on the round, from where its notes read on, not on a button the space bar would press')
  assert.match(await said(), /^Round 1\. Now home shows total 1\. Home: New or changed at the top left\.$/)
  await press('v')
  assert.match(await said(), /^Menu: New or changed at the bottom right$/)
  await page.locator('#stage .pic').focus(); await press('ArrowRight')
  assert.equal(await focus(), 'H2', 'the picture that had it is gone')
  assert.match(await said(), /^Round 2\..*Home\W New or changed in the middle\.$/)
  await press('ArrowLeft', 'k')
  assert.match(await said(), /^Kept round 1\. 1 of 3 decided\. Round 2\./)
  await press('u')
  assert.match(await said(), /^Undone\. 0 of 3 decided\. Round 1\./)
  // By the button itself: it keeps the focus for the next answer, so then the title is said too.
  await page.locator('#keep').focus(); await press('Enter')
  assert.equal(await focus(), 'keep')
  assert.match(await said(), /Round 2\. Title 2\. Now home shows total 2\./)
  await press('Tab', 'Tab'); await page.locator('#stage h2, #side h2').focus(); await press('Enter')
  assert.equal(await page.locator('#zoom').isVisible(), true, 'Enter opens the picture close up')
  await page.context().close()
})

test('Tab goes from the top to the choice in two presses, and ? lists the keys at any size', { skip }, async () => {
  const { page, press, focus } = await open({ width: 640, height: 400 })
  await press('Tab', 'Enter')
  assert.equal(await focus(), 'todo')
  await press('Enter')
  assert.equal(await focus(), 'H2')
  await press('?')
  assert.equal(await page.locator('#options dl').isVisible(), true)
  await press('Escape')
  assert.equal(await page.locator('#options').isVisible(), false)
  // Little room, as at 200%: the space bar brings up the rest of the notes before it goes on, and Shift takes them back.
  const top = () => page.locator('#side').evaluate((s) => s.scrollTop)
  await press(' ', ' ', ' ', ' ')
  assert.ok(await top() > 40, 'further down the notes')
  await press('Shift+ ')
  assert.equal(await top(), 0)
  assert.equal(await page.locator('#side h2').textContent(), 'Title 1')
  await page.context().close()
})

test('text grows with the text size set in the browser, and nothing runs off the page', { skip }, async () => {
  const large = await chromium.launch({ channel: 'chrome', args: ['--blink-settings=defaultFontSize=32'] })
  try {
    const { page, press } = await open({ width: 1280, height: 800 }, large)
    await press('ArrowRight')
    assert.equal(await page.locator('#now p').evaluate((p) => getComputedStyle(p).fontSize), '30px')
    const off = await page.evaluate(() => [...document.querySelectorAll('header button,header select,#review button,#words,.swap')].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight }).map((e) => e.id || e.className))
    assert.deepEqual(off, [])
    assert.ok((await page.locator('#stage .shot').boundingBox()).height > 200, 'the picture is still there')
    assert.ok(await page.locator('#side').evaluate((s) => s.clientHeight) > 80, 'and so are the notes')
  } finally { await large.close() }
})

test('with forced colors, buttons, what is pressed and what is decided still show', { skip }, async () => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, forcedColors: 'active', reducedMotion: 'reduce' })).newPage()
  await page.goto(url)
  for (const k of ['ArrowRight', 'k', 'd', 'ArrowLeft']) await page.keyboard.press(k)
  const look = (at, name, part) => page.locator(at).first().evaluate((e, [name, part]) => getComputedStyle(e, part)[name], [name, part])
  assert.equal(await look('#keep', 'borderTopStyle'), 'solid')
  assert.notEqual(await look('.swap [aria-pressed=true]', 'backgroundColor'), await look('.swap [aria-pressed=false]', 'backgroundColor'))
  assert.notEqual(await look('.frame.kept', 'backgroundColor', '::after'), await look('#stage', 'backgroundColor'))
  assert.equal(await look('.frame.dropped', 'borderTopStyle', '::after'), 'dashed')
  await page.context().close()
})
