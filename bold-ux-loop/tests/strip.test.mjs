// The film under the picture: one frame per step. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { decode } from '../scripts/changes.mjs'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR, ROUNDS = 30
let browser, url
const grey = (n) => n % 2 ? 0 : 120

// Each round paints one block in a place of its own, dark or grey in turn. Round 5 changes nothing in the pictures.
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun(), sha = [base]
  for (let n = 1; n <= ROUNDS; n++) sha.push(commit(`${n}.txt`, 'x', `round ${n}`))
  const blocks = []
  sha.forEach((s, n) => {
    if (n && n !== 5) blocks.push([20 + (n - 1) % 6 * 155, 80 + Math.floor((n - 1) / 6) * 92, 100, 70, grey(n)])
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    writeFileSync(join(loop, 'frames', s, 'home.png'), png(960, 600, ...blocks))
  })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + sha.slice(1).map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit ${s}.\nWhat.\n`).join('\n'))
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(viewport) {
  const page = await (await browser.newContext({ viewport, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  await page.waitForFunction((n) => document.querySelectorAll('#ticks canvas').length === n, ROUNDS) // start and every round but 5
  const film = page.locator('#ticks .frame'), box = (n) => film.nth(n).locator('.cell').boundingBox()
  return { page, film, box, title: () => page.locator('#side h2').textContent() }
}

test('the film shows what each round changed, marks what is decided, and a press or a drag goes there', { skip }, async () => {
  const { page, box, title } = await open({ width: 1280, height: 800 })
  const first = await box(0), last = await box(ROUNDS), bar = await page.locator('#scrub').boundingBox()
  assert.ok(first.x >= bar.x && last.x + last.width <= bar.x + bar.width, 'the whole run fits')
  for (const n of [1, 8, 23]) {
    const b = await box(n), shot = decode(await page.screenshot({ clip: { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), width: 2, height: 2 } }))
    assert.ok(Math.abs(shot.px[0] - grey(n)) < 12, `round ${n} shows its own block, not the top of the page: ${shot.px.join()}`)
  }
  assert.ok((await box(5)).height < (await box(6)).height / 2, 'a round without a picture of its own is a stub')

  const press = async (n) => { const b = await box(n); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2) }
  await press(12); await page.mouse.down()
  assert.equal(await title(), 'Title 12')
  assert.ok((await box(12)).width > (await box(13)).width * 1.5, 'the one you are at opens up')
  await press(20); await page.mouse.up()
  assert.equal(await title(), 'Title 20')
  await press(3)
  assert.equal(await title(), 'Title 20', 'only pointing does not move')
  assert.match(await page.locator('#peek').innerText(), /Round 3: Title 3/)

  await page.keyboard.press('d'); await page.keyboard.press('k')
  assert.ok((await box(20)).y > (await box(19)).y, 'a dropped round sinks out of the film')
  assert.equal((await box(21)).y, (await box(19)).y)
  await page.context().close()
})

test('on a phone the film slides under the finger, with the round you are at in the middle', { skip }, async () => {
  const { page, box, title } = await open({ width: 390, height: 844 })
  const middle = async (n) => { const b = await box(n); return b.x + b.width / 2 }
  assert.ok((await box(1)).width >= 16, 'wide enough to see something')
  const at = await box(0), y = at.y + 10
  await page.mouse.move(300, y); await page.mouse.down()
  for (let x = 280; x >= 20; x -= 20) await page.mouse.move(x, y)
  await page.mouse.up()
  const n = +(await title()).match(/Title (\d+)/)[1]
  assert.ok(n >= 10 && n < 18, `a long swipe goes on by as many rounds as slid past, not to the end: ${n}`)
  assert.ok(Math.abs(await middle(n) - 195) < 12)
  await page.mouse.click(await middle(n + 3), y)
  assert.equal(await title(), 'Title ' + (n + 3), 'a tap goes to the round under it')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.context().close()
})
