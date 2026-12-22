// The page in a real browser, opened from disk. Needs PLAYWRIGHT_DIR=<folder whose node_modules has playwright>.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { decode } from '../scripts/changes.mjs'
import { data, lines, makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser, url

// Four rounds, two fixed views and a third first shot at round 1: 1 changes Basket, 2 changes both, 3 neither (its own shot does), 4 nothing at all.
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun()
  const sha = [base, ...[1, 2, 3, 4].map((n) => commit(`${n}.txt`, 'x', `round ${n}`))]
  const block = [480, 300, 96, 60, 0], home = [png(960, 600), png(960, 600, block)], basket = [home[0], png(960, 600, [96, 60, 96, 60, 0]), png(960, 600, [96, 60, 96, 60, 90])]
  const frames = [[home[0], basket[0]], [home[0], basket[1]], [home[1], basket[2]], [home[1], basket[2]], [home[1], basket[2]]]
  frames.forEach(([h, b], i) => {
    mkdirSync(join(loop, 'frames', sha[i]), { recursive: true })
    writeFileSync(join(loop, 'frames', sha[i], 'home.png'), h); writeFileSync(join(loop, 'frames', sha[i], 'basket.png'), b)
    if (i) writeFileSync(join(loop, 'frames', sha[i], 'dark.png'), png(960, 600, [0, 0, 960, 600, 40]))
  })
  writeFileSync(join(loop, 'shots/round-03-before.png'), png(480, 300)); writeFileSync(join(loop, 'shots/round-03-after.png'), png(480, 300, [48, 30, 48, 30, 0]))
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }, { id: 'basket', name: 'Basket' }, { id: 'dark', name: 'Dark' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + [1, 2, 3, 4].map((n) => `## ${n}: Round title ${n}\nCommit ${sha[n]}.\n${n === 1 ? 'The total sat off screen. Now the total is always in view (at the top). Logic in `Basket` (3 tests).\nAlso fixed: a lost coupon.' : 'What.'}\n`).join('\n'))
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(steps, viewport = { width: 1280, height: 800 }) {
  const page = await (await browser.newContext({ viewport, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  for (let i = 0; i < steps; i++) await page.keyboard.press('ArrowRight')
  return page
}
// The picture on show, by its name.
const shown = (page) => page.locator('#stage .pic>img').last().getAttribute('alt')

test('each step opens on the view it changed, with the change outlined', { skip }, async () => {
  const page = await open(1)
  assert.equal(await shown(page), 'Basket, Round 1', 'not Dark, which only has its first screenshot here')
  assert.deepEqual(await page.locator('#views optgroup option').allTextContents(), ['Home, 1 change', 'Basket, 2 changes', 'Dark, no change'])
  const [mark, picture] = [await page.locator('.areas i').boundingBox(), await page.locator('#stage .shot').boundingBox()]
  assert.ok(Math.abs((mark.x - picture.x) / picture.width - .1) < .01 && Math.abs((mark.y - picture.y) / picture.height - .1) < .01, 'the outline sits on the change')

  await page.keyboard.press('ArrowRight')
  assert.equal(await shown(page), 'Home, Round 2')
  await page.keyboard.press('v')
  assert.equal(await shown(page), 'Basket, Round 2')
  await page.keyboard.press('ArrowRight')
  assert.equal(await shown(page), "Each round's own shots, Round 3", 'no fixed view shows round 3')
  assert.equal(await page.locator('.areas i').count(), 1)
  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('figcaption').textContent(), /No (screen changed|screenshot)/)
  assert.equal(await page.locator('.areas i').count(), 0)
})

test('a picked view stays put, at the steps that changed it, until All screens is chosen again', { skip }, async () => {
  const page = await open(1)
  await page.locator('#views').selectOption('home')
  assert.equal(await shown(page), 'Home, now', 'the start of one screen shows it now too')
  assert.equal(await page.locator('#side h2').textContent(), 'Home', 'round 1 left it alone, so it is as it was at the start')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#side h2').textContent(), 'Round title 2')
  assert.equal(await shown(page), 'Home, Round 2')
  await page.locator('#views').selectOption({ index: 0 }); await page.keyboard.press('ArrowLeft')
  assert.equal(await shown(page), 'Basket, Round 1')
  await page.getByRole('button', { name: 'Options' }).click()
  await page.locator('#mark').uncheck()
  assert.equal(await page.locator('.areas.new').isVisible(), false)
})

// How light the page is, 0 to 255, at a place given as shares of a picture.
async function light(page, box, x, y) {
  const { px } = decode(await page.screenshot({ clip: { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y), width: 2, height: 2 } }))
  return px[0]
}

test('B shows the picture from before in the same place, also at full size', { skip }, async () => {
  const page = await open(1), box = await page.locator('#stage .shot').boundingBox()
  assert.equal(await light(page, box, .15, .15), 0, 'after: the block round 1 added')
  await page.keyboard.press('b')
  assert.equal(await light(page, box, .15, .15), 255, 'before: no block')
  assert.equal(await page.getByRole('button', { name: 'Before', exact: true }).getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft')
  assert.equal(await light(page, box, .15, .15), 0, 'every step opens on after')

  await page.locator('#stage .pic').click()
  const big = await page.locator('#zoom .shot').boundingBox()
  assert.equal(await light(page, big, .15, .15), 0)
  await page.locator('#zoom').getByRole('button', { name: 'Before' }).click() // fails when the picture covers the buttons
  assert.equal(await light(page, big, .15, .15), 255)
  await page.keyboard.press('b')
  assert.equal(await light(page, big, .15, .15), 0)
})

test('before and after share one full-width picture with a divider to drag', { skip }, async () => {
  const page = await open(1), alone = await page.locator('#stage .shot').boundingBox()
  await page.getByRole('button', { name: 'Both' }).click()
  const box = await page.locator('#stage .shot').boundingBox()
  assert.equal(await page.locator('#stage .shot').count(), 1)
  assert.equal(box.width, alone.width)
  const drag = async (from, to) => {
    await page.mouse.move(box.x + box.width * from, box.y + box.height * .5); await page.mouse.down()
    await page.mouse.move(box.x + box.width * to, box.y + box.height * .5, { steps: 4 }); await page.mouse.up()
  }
  await drag(.5, .8)
  assert.equal(await light(page, box, .12, .12), 255, 'left of the divider is before')
  assert.equal(await page.locator('#zoom').isVisible(), false, 'a drag does not open full size')
  await drag(.8, .02)
  assert.equal(await light(page, box, .12, .12), 0, 'right of it is after')

  const divider = page.getByRole('slider', { name: /Before round 1|Before: start/ })
  await divider.focus()
  const at = +await divider.getAttribute('aria-valuenow')
  await page.keyboard.press('ArrowRight')
  assert.ok(+await divider.getAttribute('aria-valuenow') > at)
  assert.match(await page.locator('#range').inputValue(), /^1$/, 'arrows on the divider do not change the step')

  await divider.blur()
  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('#range').inputValue(), /^2$/)
  assert.equal(await page.locator('.divider').count(), 1, 'the next round shows both too')
  await page.keyboard.press('b')
  assert.equal(await page.getByRole('button', { name: 'Before', exact: true }).getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.divider').count(), 0, 'one of the two ends it')
  await page.keyboard.press('ArrowLeft')
  await page.getByRole('button', { name: 'Both' }).click()

  await page.setViewportSize({ width: 1280, height: 360 })
  await page.waitForFunction(() => document.querySelectorAll('#stage figure').length === 2) // side by side when that costs no size
})

test('on a phone the picture fills the width, with the decision and the way on under the thumb', { skip }, async () => {
  const page = await open(1, { width: 390, height: 844 }), box = (id) => page.locator(id).boundingBox()
  const picture = await box('#stage .shot'), set = await box('#set'), title = await box('#side h2')
  assert.ok(picture.width > 370, 'the picture is as wide as the page')
  assert.ok(set.y - picture.y - picture.height < 90 && title.y - set.y - set.height < 45, 'the small pictures and the title follow the picture, with no empty space between')
  const row = await Promise.all(['#prev', '#keep', '#drop', '#next'].map(box))
  assert.ok(row.every((b, i) => b.y === row[0].y && b.height >= 44 && (!i || b.x > row[i - 1].x + row[i - 1].width)), 'back, Keep, Drop and forward on one row')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.locator('#next').click()
  assert.match(await page.locator('#side h2').textContent(), /Round title 2/)
  await page.getByRole('button', { name: 'Both' }).click()
  assert.equal(await page.locator('.divider').count(), 1)

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('#prev').click()
  assert.match(await page.locator('#range').inputValue(), /^1$/)
})

test('the opening is the one page about the whole run: every round in one picture, a press from the start and now', { skip }, async () => {
  const page = await open(0), every = page.locator('#set button').filter({ hasText: 'Every round' }), wall = page.locator('#stage .wall button'), back = page.getByRole('button', { name: 'Whole run' })
  assert.equal(await page.locator('.divider').count(), 1, 'first the start and now')
  assert.equal(await back.isVisible(), false, 'already there')
  await every.click()
  assert.equal(await every.getAttribute('aria-current'), 'true')
  assert.deepEqual(await wall.evaluateAll((all) => all.map((b) => b.getAttribute('aria-label'))), ['Round 1: Round title 1', 'Round 2: Round title 2', 'Round 3: Round title 3'])
  await page.waitForFunction(() => document.querySelectorAll('.wall canvas').length === 6)
  const cut = await wall.first().locator('.close').boundingBox(), dark = async () => { const { px } = decode(await page.screenshot({ clip: cut })); return px.filter((v) => v < 9).length / px.length }
  assert.ok(await dark() > .05, 'the block round 1 added, much larger than the 1% of the picture it is')
  await page.keyboard.press('b')
  assert.ok(await dark() < .01, 'gone in the picture from before, of a fixed view too')

  await wall.nth(1).click()
  await page.keyboard.press('d')
  assert.match(await page.locator('#side h2').textContent(), /Round title 3/)
  await back.click()
  assert.equal(await wall.count(), 3, 'back on the picture you left')
  assert.match(await wall.nth(1).getAttribute('aria-label'), /dropped/)
  assert.deepEqual(await wall.locator('.close > :first-child').evaluateAll((all) => all.map((x) => getComputedStyle(x).opacity)), ['1', '0.35', '1'], 'a dropped round fades')
  await page.keyboard.press('v')
  assert.equal(await page.locator('.divider').count(), 1, 'V goes on to the start and now')
  await page.context().close()
})

test('a review goes round by round, is picked up where it stopped, and ends on what to send', { skip }, async () => {
  const page = await open(1), pressed = () => page.locator('#pick button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-pressed') === 'true'))
  const at = () => page.locator('#side h2').textContent(), sum = () => page.locator('#dropsum').textContent()
  assert.deepEqual(await pressed(), [false, false], 'nothing is decided for you')
  assert.match(await sum(), /^0 of 4 decided/)
  const spot = await page.locator('#keep').boundingBox()
  await page.keyboard.press('k')
  assert.match(await at(), /Round title 2/, 'deciding moves on')
  await page.keyboard.press('d')
  assert.match(await at(), /Round title 3/)
  assert.deepEqual(await page.locator('#keep').boundingBox(), spot, 'the buttons stay under the pointer')
  await page.keyboard.press('u')
  assert.match(await at(), /Round title 2/, 'undo goes back to it')
  assert.deepEqual(await pressed(), [false, false])
  await page.keyboard.press('d')
  assert.match(await sum(), /^2 of 4 decided/)

  await page.keyboard.press('Home')
  await page.reload()
  assert.match(await at(), /Round title 3/, 'opens on the next one to decide')
  assert.match(await page.locator('#side').textContent(), /2 decided, 2 left/)
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('k')
  assert.match(await at(), /Round title 3/, 'the one skipped comes back')
  assert.equal(await page.locator('#finish').isVisible(), false)
  await page.keyboard.press('k')

  const finish = page.locator('#finish')
  assert.match(await finish.locator('h2').textContent(), /All 4 decided/)
  assert.deepEqual(await finish.locator('.out strong').allTextContents(), ['Round title 2'])
  await page.evaluate(() => { navigator.clipboard.writeText = (text) => { window.sent = text; return Promise.resolve() } })
  await finish.getByRole('button', { name: 'Copy drop request' }).click()
  const sent = await page.evaluate(() => window.sent)
  assert.match(sent, /- Round 2: Round title 2/)
  assert.doesNotMatch(sent, /Round title [134]/)
  assert.doesNotMatch(await finish.innerText(), /Round title [134]/, 'only what goes; the opening lists the rest')
  await finish.getByRole('button', { name: /^Keep round 2/ }).click()
  assert.match(await finish.textContent(), /Nothing to drop/)
})

test('words and a place go with Keep or Drop, are there when you come back, and are in what you send', { skip }, async () => {
  const page = await open(1), field = page.getByRole('textbox', { name: /what to change/i }), title = () => page.locator('#side h2').textContent()
  const spot = await page.locator('#keep').boundingBox(), box = await page.locator('#stage .shot').boundingBox()
  await page.keyboard.press('c')
  await page.keyboard.type('Make the back door wider')
  await page.mouse.click(box.x + box.width * .5, box.y + box.height * .7)
  assert.equal(await page.locator('#zoom').isVisible(), false, 'while you write, a press marks the place')
  await page.keyboard.type('!')
  assert.match(await title(), /Round title 1/, 'letters are words here, not Keep and Drop')
  assert.ok(await light(page, box, .5, .7) < 60, 'the mark is where you pressed')
  assert.deepEqual(await page.locator('#keep').boundingBox(), spot, 'the field grows away from Keep and Drop')
  await page.keyboard.press('Enter')
  await page.keyboard.press('b')
  assert.equal(await light(page, box, .5, .7), 255, 'the mark belongs to the picture from after')
  await page.keyboard.press('k')
  assert.match(await title(), /Round title 2/)
  assert.equal(await field.inputValue(), '', 'each round has its own words')
  await field.click()
  await page.keyboard.type('It hides'); await page.keyboard.press('Shift+Enter'); await page.keyboard.type('the total')
  await page.locator('#drop').click()

  await page.reload()
  await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight')
  assert.equal(await field.inputValue(), 'Make the back door wider!')
  assert.ok(await light(page, box, .5, .7) < 60)
  await page.locator('#stage .pic').click()
  assert.equal(await page.locator('#zoom').isVisible(), true, 'not writing: a press opens full size again')
  await page.keyboard.press('Escape')

  await page.locator('#done').click()
  const finish = page.locator('#finish')
  assert.match(await finish.innerText(), /Dropping 1[^]*Round title 2[^]*It hides[^]*Changing 1[^]*Round title 1[^]*Make the back door wider!/)
  await page.evaluate(() => { navigator.clipboard.writeText = (text) => { window.sent = text; return Promise.resolve() } })
  await finish.locator('#copy').click()
  const sent = (await page.evaluate(() => window.sent)).split('\n'), { steps, loop } = data(join(fileURLToPath(url), '..'))
  assert.equal(sent[sent.findIndex((l) => l.startsWith('- Round 2: ')) + 1], '  Why: It hides the total')
  const at = sent.findIndex((l) => l.startsWith('- Round 1: '))
  assert.equal(sent[at + 1], '  Change: Make the back door wider!')
  assert.equal(sent[at + 2], `  Where: 50% from the left, 70% from the top of ${loop}/frames/${steps[1].sha}/basket.png (Basket, after)`)
  assert.ok(sent.findIndex((l) => l.startsWith('node ') && l.includes(' ' + steps[2].sha.slice(0, 12) + ' --branch ') && !l.includes(steps[1].sha.slice(0, 12))) < at, 'the drops run first, without the round that stays')

  await finish.getByRole('button', { name: /^Keep round 2/ }).click()
  assert.match(await finish.innerText(), /Changing 2/, 'kept after all, its words are now a change')
  await finish.locator('#copy').click()
  assert.doesNotMatch(await page.evaluate(() => window.sent), /drop|^node /m)
  await page.context().close()
})

test('drops saved before there was a Keep still count, and the rest can be kept in one go', { skip }, async () => {
  const page = await open(0)
  await page.evaluate(() => { const { loop, branch, steps } = JSON.parse(document.scripts[0].textContent.match(/^const run = (.*)$/m)[1]); localStorage.setItem('bold-ux-loop:' + loop + ':' + branch, JSON.stringify([steps[2].sha])) })
  await page.reload()
  assert.match(await page.locator('#side h2').textContent(), /Round title 3/)
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.getByRole('button', { name: 'Keep the other 3' }).click()
  assert.match(await page.locator('#finish h2').textContent(), /All 4 decided/)
  assert.deepEqual(await page.locator('#finish .out strong').allTextContents(), ['Round title 2'])
})

// Two rounds on one view: 1 slips a banner in above a list, 2 takes the banner out again.
test('what is new is outlined, what went is dashed on the old picture, and what moved glides', { skip }, async () => {
  const { repo, loop, commit, base } = makeRun()
  const sha = [base, commit('1.txt', 'x', 'round 1'), commit('2.txt', 'x', 'round 2')]
  const list = (y) => lines(1, 96, y, 400, 8), without = png(960, 600, ...list(120)), withIt = png(960, 600, ...lines(3, 96, 120, 400, 4), ...list(240))
  ;[without, withIt, without].forEach((bytes, i) => { mkdirSync(join(loop, 'frames', sha[i]), { recursive: true }); writeFileSync(join(loop, 'frames', sha[i], 'home.png'), bytes) })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }] }`)
  writeFileSync(join(loop, 'LOG.md'), `# Loop\n\n## 1: Banner in\nCommit ${sha[1]}.\nWhat.\n\n## 2: Banner out\nCommit ${sha[2]}.\nWhat.\n`)
  assert.equal(node('timeline.mjs', loop).status, 0)
  // An answer kept from an older build has no places for gone and moved, so a rebuild must work it out again.
  const file = join(loop, 'timeline.html'), old = JSON.stringify({ ...data(loop), compared: 1, changes: Object.fromEntries(Object.keys(data(loop).changes).map((k) => [k, { area: 1, boxes: [] }])) })
  writeFileSync(file, `const run = ${old}\n`)
  assert.equal(node('timeline.mjs', loop).status, 0)

  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(pathToFileURL(file).href)
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('.new i').count(), 1)
  await page.waitForTimeout(500) // the outline lands
  const picture = await page.locator('#stage .shot').boundingBox(), mark = await page.locator('.new i').boundingBox()
  assert.ok(Math.abs((mark.y - picture.y) / picture.height - .2) < .04 && mark.height / picture.height < .2, 'around the banner, not the list under it')
  assert.match(await page.locator('figcaption').textContent(), /New or changed in 1 place\. The rest only moved/)
  await page.keyboard.press('b')
  assert.ok(await page.locator('.glide span').count() >= 1, 'the list is on its way')
  await page.waitForFunction(() => !document.querySelector('.glide'))

  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('figcaption').textContent(), /Taken away from 1 place/)
  assert.equal(await page.locator('.new i').count(), 0)
  assert.equal(await page.locator('.past i').count(), 1)
  await page.context().close()
})

test('the notes say what is new first and why after', { skip }, async () => {
  const page = await open(1), side = page.locator('#side')
  assert.deepEqual(await side.locator('#now .prose').allTextContents(), ['Now the total is always in view (at the top).'])
  assert.match(await side.innerText(), /Why\s+The total sat off screen\.\s+Also fixed\s+A lost coupon\./)
  assert.equal(await side.getByText('Logic in').isVisible(), false)
  await side.getByText('Full notes').click()
  assert.equal(await side.getByText('Logic in').isVisible(), true)
  await page.keyboard.press('ArrowRight')
  assert.equal(await side.getByText('Full notes').count(), 0, 'nothing was left out of round 2')
})

// Four rounds: 2 and 4 rewrite a line of round 1, 3 is in the same file but not in the way.
test('a drop that is not clean says how big it is and which rounds are tied to it, and can take them along', { skip }, async () => {
  const { repo, loop, commit } = makeRun()
  const rows = (o) => Array.from({ length: 40 }, (_, i) => o[i] ?? `row ${i}`).join('\n') + '\n'
  const sha = [{}, { 5: 'one', 30: 'one' }, { 5: 'two', 30: 'one' }, { 5: 'two', 30: 'one', 18: 'three' }, { 5: 'two', 30: 'four', 18: 'three' }].map((o, i) => commit('a.txt', rows(o), `round ${i}`))
  sha.forEach((s, i) => { mkdirSync(join(loop, 'frames', s), { recursive: true }); writeFileSync(join(loop, 'frames', s, 'home.png'), png(960, 600, [96 * i, 60, 96, 60, 0])) })
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${sha[0]}', views: [{ id: 'home', name: 'Home' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + [1, 2, 3, 4].map((n) => `## ${n}: Title ${n}\nCommit ${sha[n]}.\nWhat.\n`).join('\n'))
  assert.equal(node('timeline.mjs', loop).status, 0)
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(pathToFileURL(join(loop, 'timeline.html')).href)
  const title = () => page.locator('#side h2').textContent(), cost = page.locator('#cost'), finish = page.locator('#finish')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#ease').textContent(), 'small hand merge')
  assert.equal(await page.locator('#ticks .tie').count(), 2, 'the line joins it to rounds 2 and 4')
  const spot = await page.locator('#keep').boundingBox()
  await cost.getByText('Changed again by rounds 2 and 4').click()
  assert.match(await cost.innerText(), /2 places in 1 file/)
  assert.deepEqual(await page.locator('#keep').boundingBox(), spot, 'opening it does not move Keep and Drop')
  await cost.getByRole('button', { name: /Look at round 4/ }).click()
  assert.equal(await page.locator('#zoom .shot').isVisible(), true)
  await page.keyboard.press('Escape')
  assert.match(await title(), /Title 1/, 'a look at another round does not lose your place')

  await cost.getByRole('button', { name: /Drop it with rounds 2 and 4/ }).click()
  assert.match(await page.locator('#dropsum').textContent(), /3 of 4 decided/)
  assert.match(await title(), /Title 3/, 'on to the next one left')
  assert.equal(await page.locator('#ease').textContent(), 'comes out cleanly')
  assert.equal(await page.locator('#ticks .tie').count(), 0)
  await page.keyboard.press('u')
  assert.match(await page.locator('#dropsum').textContent(), /0 of 4 decided/, 'one undo takes all three back')

  await page.keyboard.press('d')
  await page.locator('#done').click()
  assert.match(await finish.innerText(), /Small hand merge/)
  await finish.getByRole('button', { name: /Drop rounds 2 and 4 too/ }).click()
  assert.deepEqual(await finish.locator('.out strong').allTextContents(), ['Title 1', 'Title 2', 'Title 4'])
  assert.doesNotMatch(await finish.innerText(), /hand merge/i)

  await finish.getByRole('button', { name: 'Close' }).click()
  await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight')
  await page.locator('#undo').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#side #cost').waitFor() // on a phone it reads on from the notes
  await page.context().close()
})
