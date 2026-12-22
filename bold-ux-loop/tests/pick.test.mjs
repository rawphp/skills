// Which picture stands for a step: a screen the round made, its real work, never a clock. Needs PLAYWRIGHT_DIR, as viewer.test.mjs.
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

// steps: [{ title, screens, shots: { view: blocks } }], the first one is the start; no title makes an extra commit.
async function open(views, steps) {
  const { repo, loop, commit, base } = makeRun()
  let log = '# Loop\n', n = 0
  steps.forEach(({ title, screens, shots }, i) => {
    const sha = i ? commit(`${i}.txt`, 'x', title ?? 'fix: a small thing') : base
    if (title) log += `\n## ${++n}: ${title}\nCommit ${sha}. Screens: ${screens}.\nWhat.\n`
    mkdirSync(join(loop, 'frames', sha), { recursive: true })
    for (const [id, blocks] of Object.entries(shots)) writeFileSync(join(loop, 'frames', sha, `${id}.png`), png(960, 600, ...blocks))
  })
  writeFileSync(join(loop, 'LOG.md'), log)
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: ${JSON.stringify(views.map(([id, name]) => ({ id, name })))} }`)
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr)
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(pathToFileURL(join(loop, 'timeline.html')).href)
  return page
}
const shown = (page) => page.locator('#views option:checked').textContent()
const caption = (page) => page.locator('#stage figcaption').textContent()
const next = (page) => page.keyboard.press('ArrowRight')

test('a screen the round names and that is shot for the first time leads; one it does not name comes last', { skip }, async () => {
  const big = [300, 100, 400, 300, 60], all = [0, 0, 960, 600, 40]
  const page = await open([['home', 'Home'], ['gifts', 'Gift list'], ['dark', 'Home, dark']], [
    { shots: { home: [] } },
    { title: 'Presents in one place', screens: 'new gift lists view, home', shots: { home: [big], gifts: [all] } },
    { title: 'A calmer page', screens: 'home', shots: { home: [], gifts: [all], dark: [all] } },
  ])
  await next(page)
  assert.equal(await shown(page), 'Gift list')
  assert.match(await caption(page), /First screenshot/)
  await next(page)
  assert.equal(await shown(page), 'Home, changed most')
  await page.context().close()
})

// A clock on Till ticks at every step. Round 3 also adds a small block there; Shelf is redesigned in one place by every round.
test('a clock never stands for a step, and a place that every round works on is no clock', { skip }, async () => {
  const clock = (i) => [800, 40, 60 + i * 6, 40, i * 25], block = [200, 300, 40, 30, 0], shelf = (i) => [100, 100, 300, 200, i * 30]
  const steps = (screens, extra) => [0, 1, 2, 3, 4, 5, 6].map((i) => ({
    title: i && i !== 5 ? `Step ${i}` : undefined, screens, shots: extra(i),
  }))
  const till = await open([['till', 'Till']], steps('stock', (i) => ({ till: [clock(i), ...(i >= 3 ? [block] : [])] })))
  await next(till)
  assert.match(await caption(till), /Only live content changed/)
  await next(till); await next(till)
  assert.equal(await shown(till), 'Till, changed most')
  assert.equal(await till.locator('#stage .new i').count(), 1, 'the clock has no outline')
  const [mark, picture] = [await till.locator('#stage .new i').boundingBox(), await till.locator('#stage .shot').boundingBox()]
  assert.ok((mark.x - picture.x) / picture.width < .3, 'the outline is on the block')
  await next(till); await next(till)
  assert.match(await caption(till), /Only live content changed/)
  await till.keyboard.press('w')
  assert.match(await till.locator('#board .rest').textContent(), /fix: a small thing/, 'a commit with only the clock is no change of its own')
  assert.equal(await till.locator('.card').count(), 5, 'every round keeps its card')
  assert.equal(await till.getByText('Maybe only live content').count(), 4, 'all but round 3')
  await till.context().close()

  const page = await open([['shelf', 'Shelf']], steps('shelf', (i) => ({ shelf: [shelf(i)] })))
  for (let i = 1; i <= 6; i++) {
    await next(page)
    assert.match(await caption(page), /New or changed in 1 place/, `step ${i}`)
  }
  await page.context().close()
})
