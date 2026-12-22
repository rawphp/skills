// The page under a thumb: a touch screen held upright and sideways, and a picture close up. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser, url

// Round 1 changes a small place near the right edge of a wide picture, round 2 one low down in a tall picture.
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun(), sha = [base, ...[1, 2].map((n) => commit(`${n}.txt`, 'x', `round ${n}`))]
  const wide = [png(1440, 900), png(1440, 900, [1260, 180, 72, 45, 0])], tall = [png(780, 1688), png(780, 1688, [390, 1350, 78, 60, 0])]
  sha.forEach((s, n) => {
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    writeFileSync(join(loop, 'frames', s, 'desk.png'), wide[Math.min(n, 1)]); writeFileSync(join(loop, 'frames', s, 'app.png'), tall[Math.max(0, n - 1)])
  })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'desk', name: 'Desk' }, { id: 'app', name: 'App' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + [1, 2].map((n) => `## ${n}: Title ${n}\nCommit ${sha[n]}. Screens: all.\nNow the total is in view.\n`).join('\n'))
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(steps, width, height, init) {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  if (init) await page.addInitScript(init)
  await page.goto(url)
  for (let i = 0; i < steps; i++) await page.keyboard.press('ArrowRight')
  const cdp = await page.context().newCDPSession(page)
  page.touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  return page
}
const box = (page, at) => page.locator(at).last().boundingBox()
const inside = (a, b, name) => assert.ok(a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.width <= b.x + b.width + 1 && a.y + a.height <= b.y + b.height + 1, `${name}: ${JSON.stringify([a, b])}`)
const near = (a, b, by, name) => assert.ok(Math.abs(a - b) <= by, `${name}: ${a} and ${b}`)

test('held sideways, the picture has the height of the phone and the choice is beside it', { skip }, async () => {
  for (const [width, height] of [[844, 390], [667, 375], [932, 430], [800, 600]]) {
    const page = await open(1, width, height), size = `${width} x ${height}`, screen = { x: 0, y: 0, width, height }
    const picture = await box(page, '#stage .shot'), rest = await Promise.all(['#keep', '#drop', '#next', '#done', '#words', '#scrub'].map((at) => box(page, at)))
    assert.ok(picture.width > width * .42, `${size}: ${picture.width}`)
    for (const b of rest) { inside(b, screen, size); assert.ok(b.x >= picture.x + picture.width, `${size}: beside the picture`) }
    assert.ok((await box(page, '#side')).height > 70, 'the notes can be read')
    await page.keyboard.press('ArrowRight')
    assert.ok((await box(page, '#stage .shot')).height > height * .7, `${size}: a tall picture`)
    await page.context().close()
  }
})

test('a press opens the picture at the change, and it pinches, drags and goes back under the fingers', { skip }, async () => {
  const page = await open(1, 390, 844), shot = '#zoom .shot', frame = '#zoom .big'
  await page.locator('#stage .pic').tap()
  const view = await box(page, frame), first = await box(page, shot), mark = await box(page, '#zoom .areas.new i')
  assert.ok(first.width > 780, 'large enough to read')
  inside(mark, view, 'the change is in view')
  const close = await page.getByRole('button', { name: 'Close', exact: true }).boundingBox()
  assert.ok(close.y > 700 && close.x + close.width <= 390, 'the buttons are under the thumb')

  // Away from the edges, two fingers a third further apart make it a third larger, and what was between them stays there.
  const y = first.y + first.height / 2
  const spot = async (x, y) => { const b = await box(page, shot); return [(x - b.x) / b.width, (y - b.y) / b.height] }
  await page.touch('Start', [200, y]); await page.touch('Move', [230, y]); await page.touch('Move', [260, y]); await page.touch('End')
  near((await box(page, shot)).x - first.x, 60, 8, 'the picture follows one finger')
  const [before, was] = [await spot(200, y), (await box(page, shot)).width]
  await page.touch('Start', [140, y], [260, y]); await page.touch('Move', [130, y], [270, y]); await page.touch('Move', [120, y], [280, y])
  const after = await spot(200, y)
  await page.touch('End')
  near((await box(page, shot)).width / was, 4 / 3, .02, 'size'); near(after[0], before[0], .01, 'across'); near(after[1], before[1], .01, 'down')

  await page.touchscreen.tap(200, 300); await page.touchscreen.tap(200, 300)
  near((await box(page, shot)).width, 390, 1, 'pressed twice: the whole width')
  await page.touchscreen.tap(200, 420); await page.touchscreen.tap(200, 420)
  assert.ok((await box(page, shot)).width > 780, 'and twice more: close again')

  // Turned sideways it stays as close, and Keep is where it was left.
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: 'Fit width' }).click()
  near((await box(page, shot)).width, 844, 1, 'the width of the turned phone')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.locator('#review #words').waitFor() // the words are back beside Keep and Drop
  await page.context().close()
})

test('two fingers on the picture of a step open it and go on in the same movement', { skip }, async () => {
  const page = await open(1, 390, 844), small = await box(page, '#stage .shot'), x = small.x + small.width / 2, y = small.y + small.height / 2
  await page.touch('Start', [x - 40, y], [x + 40, y]); await page.touch('Move', [x - 60, y], [x + 60, y]); await page.touch('Move', [x - 80, y], [x + 80, y]); await page.touch('End')
  assert.equal(await page.locator('#zoom').isVisible(), true)
  near((await box(page, '#zoom .shot')).width / small.width, 2, .1, 'twice as far apart, twice as large')
  assert.match(await page.locator('#side h2').textContent(), /Title 1/)
  await page.context().close()
})

test('a place is marked where the picture is large, and the words stay above the keyboard', { skip }, async () => {
  // The keyboard of an iPhone lies over the page and only the visual viewport says so.
  const page = await open(2, 390, 844, () => {
    const seen = Object.assign(new EventTarget(), { width: 390, height: 844, offsetTop: 0, offsetLeft: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: seen })
    window.keyboard = (up) => { seen.height = up ? 508 : 844; seen.dispatchEvent(new Event('resize')) }
  })
  await page.locator('#words').tap()
  await page.evaluate(() => window.keyboard(true))
  await page.keyboard.type('Wider')
  const above = { x: 0, y: 0, width: 390, height: 508 }
  for (const at of ['#stage .shot', '#words', '#told', '#keep']) inside(await box(page, at), above, at)
  assert.ok((await box(page, '#stage .shot')).height > 250, 'and the picture has what is left')
  await page.locator('#keep').tap()
  assert.match(await page.locator('#dropsum').textContent(), /1 of 2/, 'Keep does not move away from the finger')
  await page.keyboard.press('Escape')
  await page.evaluate(() => { window.keyboard(false); document.querySelector('#finish').close() })
  await page.keyboard.press('End')

  await page.locator('#stage .pic').tap()
  await page.locator('#zoom #words').tap()
  await page.evaluate(() => window.keyboard(true))
  for (const at of ['#words', '#told', '#size']) inside(await box(page, at), above, at)
  const change = await box(page, '#zoom .areas.new i')
  inside(change, above, 'the change')
  await page.touchscreen.tap(change.x + change.width / 2, change.y + change.height / 2)
  await page.keyboard.type('!')
  assert.match(await page.locator('#where .note').textContent(), /Place marked/)
  const at = await page.evaluate(() => Object.values(JSON.parse(localStorage[Object.keys(localStorage).find((k) => k.endsWith(':notes'))]))[0])
  assert.equal(at.text, 'Wider!')
  near(at.at.x, 429 / 780, .01, 'across'); near(at.at.y, 1380 / 1688, .01, 'down')
  assert.equal(at.at.side, 'after')
  await page.locator('#told').tap()
  await page.evaluate(() => window.keyboard(false))
  await page.getByRole('button', { name: 'Close', exact: true }).tap()
  assert.equal(await page.locator('#stage .spot').count(), 1, 'the mark is on the page too')
  assert.equal(await page.locator('#review #words').inputValue(), 'Wider!')
  await page.context().close()
})
