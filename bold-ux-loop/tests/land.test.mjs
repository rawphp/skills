// How a long run answers to the hand: one press is one choice, it is seen to land, and every notch of the wheel moves.
// Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR, ROUNDS = 12
let browser, url

// Every round changes both views, so that each has small pictures beside the big one.
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun(), sha = [base]
  for (let n = 1; n <= ROUNDS; n++) sha.push(commit(`${n}.txt`, 'x', `round ${n}`))
  sha.forEach((s, n) => {
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    for (const [id, y] of [['home', 60], ['basket', 300]]) writeFileSync(join(loop, 'frames', s, id + '.png'), png(960, 600, [20 + n * 70, y, 60, 90, 0]))
  })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }, { id: 'basket', name: 'Basket' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + sha.slice(1).map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit ${s}.\nWhat.\n`).join('\n'))
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(reducedMotion = 'reduce') {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  await page.keyboard.press('ArrowRight')
  return { page, title: () => page.locator('#side h2').textContent(), decided: async () => parseInt(await page.locator('#dropsum').textContent()) }
}

test('one press is one choice: a key held down or a double click never decides a round nobody saw', { skip }, async () => {
  const { page, title, decided } = await open()
  for (let i = 0; i < 6; i++) await page.keyboard.down('k') // each one after the first is a repeat
  await page.keyboard.up('k')
  assert.equal(await decided(), 1)
  assert.equal(await title(), 'Title 2')
  await page.locator('#drop').dblclick()
  assert.equal(await decided(), 2)
  assert.equal(await title(), 'Title 3')
  await page.waitForTimeout(450)
  await page.locator('#keep').click()
  assert.equal(await decided(), 3, 'the next press counts')
  for (let i = 0; i < 4; i++) await page.keyboard.down('ArrowRight')
  assert.equal(await title(), 'Title 8', 'an arrow held down goes on')
  await page.context().close()
})

test('a choice is seen to land in its place on the film, with the next round there already, and Undo brings it back', { skip }, async () => {
  const { page, title } = await open('no-preference')
  await page.locator('#stage .pic>img').last().evaluate((i) => i.decode())
  // Held at its last moment, to see where it goes.
  const flight = () => page.evaluate(() => {
    const e = document.querySelector('.flight'), [a] = e.getAnimations(), r = (x) => { const { left, top, width, height } = x.getBoundingClientRect(); return [left + width / 2, top + height / 2, width] }
    a.pause(); a.currentTime = 0
    const from = r(e)
    a.currentTime = a.effect.getComputedTiming().endTime - .01
    const out = { from, to: r(e), src: e.querySelector('img').getAttribute('src'), kind: e.className }
    a.finish()
    return out
  })
  const place = (n) => page.evaluate((n) => { const f = [...document.querySelectorAll('#ticks .frame')][n]; f.getAnimations({ subtree: true }).forEach((a) => a.finish()); const { left, top, width, height } = f.getBoundingClientRect(); return [left + width / 2, top + height / 2] }, n)
  const near = (a, b, says) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 14, `${says}: ${a} and ${b}`)
  const src = await page.locator('#stage .pic>img').last().getAttribute('src')
  await page.keyboard.press('d')
  assert.equal(await title(), 'Title 2')
  const down = await flight()
  assert.equal(down.src, src, 'the picture that was decided on')
  assert.match(down.kind, /drop/)
  assert.ok(down.from[2] > 500 && down.to[2] < 100, 'from the stage down to the size of the film')
  near(down.to, await place(1), 'it ends on its own frame')
  await page.waitForFunction(() => !document.querySelector('.flight'))
  await page.keyboard.press('u')
  assert.equal(await title(), 'Title 1')
  const up = await flight()
  near(up.from, await place(1), 'out of the film again')
  assert.ok(up.to[2] > 500)
  await page.context().close()

  const still = await open()
  await still.page.keyboard.press('k')
  assert.equal(await still.page.locator('.flight').count(), 0, 'not for who asked for less motion')
  await still.page.context().close()
})

test('every notch of the wheel moves, and only the picture on show is held at full size', { skip }, async () => {
  const { page } = await open(), at = () => page.locator('#range').inputValue()
  await page.mouse.move(500, 300)
  for (let i = 0, was = await at(); i < 6; i++) {
    await page.mouse.wheel(0, 100)
    await page.waitForFunction((was) => document.querySelector('#range').value > was, was, { timeout: 3000 })
    was = await at()
    await page.waitForTimeout(250) // the wheel comes to rest
  }
  assert.equal(await at(), '7')
  await page.waitForFunction(() => { const c = [...document.querySelectorAll('#set .thumb')]; return c.length > 1 && c.every((e) => e.firstChild?.width === 168) })
  assert.equal(await page.locator('#set img').count(), 0)
  await page.context().close()
})
