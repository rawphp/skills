// The look, where it can be measured: what is readable, big enough to press, and stays in its place. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser, url

// Round 1 changes one place, 2 two places and a second view, 3 nothing, 4 takes something away. Both views are phone pictures.
before(async () => {
  if (skip) return
  const { repo, loop, commit, base } = makeRun(), sha = [base, ...[1, 2, 3, 4].map((n) => commit('index.html', `<p>${n}</p>`, `round ${n}`))]
  const a = [40, 100, 90, 60, 0], b = [220, 500, 90, 60, 0], c = [40, 300, 90, 60, 90]
  const home = [[], [a], [a, b, c], [a, b, c], [b, c]], menu = [[], [], [a], [a], [a]]
  sha.forEach((s, n) => {
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    writeFileSync(join(loop, 'frames', s, 'home.png'), png(390, 800, ...home[n])); writeFileSync(join(loop, 'frames', s, 'menu.png'), png(390, 800, ...menu[n]))
  })
  writeFileSync(join(loop, 'shots/round-01-after.png'), png(390, 800, a))
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }, { id: 'menu', name: 'Menu' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + [1, 2, 3, 4].map((n) => `## ${n}: Title ${n}\nCommit ${sha[n]}. Screens: home.\nBefore, the total was off screen. Now \`home\` shows it.\nLoose ends from ${n}:\n- One.\n`).join('\n'))
  commit('notes.txt', 'x', 'fix: a small thing'); commit('docs/a.md', 'x', 'docs: say how')
  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  url = pathToFileURL(join(loop, 'timeline.html')).href
  browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' })
})
after(() => browser?.close())

async function open(viewport, colorScheme = 'light') {
  const page = await (await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  return page
}

// What is on show and hard to read (under 13px, or under 4.5 to 1 on what lies behind it) or hard to press (under 36px high).
const faults = () => {
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const over = (layers) => { pen.clearRect(0, 0, 1, 1); for (const c of layers) { pen.fillStyle = c; pen.fillRect(0, 0, 1, 1) } return [...pen.getImageData(0, 0, 1, 1).data] }
  const light = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
  const root = document.querySelector('dialog[open]') ?? document.body, out = [], seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let t; (t = walk.nextNode());) {
    const e = t.parentElement, look = getComputedStyle(e)
    if (!t.data.trim() || !seen(e) || e.closest('option,button:disabled,#say,script,style')) continue
    const behind = []
    for (let p = e; p; p = p.parentElement) behind.unshift(getComputedStyle(p).backgroundColor)
    const [x, y] = [light(over(behind)), light(over([...behind, look.color]))].sort((a, b) => b - a), ratio = (x + .05) / (y + .05)
    if (parseFloat(look.fontSize) < 13 || ratio < 4.5) out.push(`"${t.data.trim().slice(0, 30)}" ${look.fontSize} ${ratio.toFixed(1)}`)
  }
  for (const e of root.querySelectorAll('button,select,summary,label')) if (seen(e) && e.offsetHeight < 36) out.push(`${e.tagName} "${e.textContent.trim().slice(0, 30)}" ${e.offsetHeight}px high`)
  return out
}

test('every screen can be read and pressed, in light and dark, on a desktop and a phone', { skip }, async () => {
  for (const scheme of ['light', 'dark']) for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await open(viewport, scheme), check = async (name) => assert.deepEqual(await page.evaluate(faults), [], `${name}, ${scheme}, ${viewport.width}`)
    await check('opening')
    await page.keyboard.press('ArrowRight'); await check('a step')
    await page.locator('#words').fill('Make it wider'); await page.locator('#stage .shot').last().click(); await check('writing'); await page.keyboard.press('Enter')
    await page.keyboard.press('k'); await page.keyboard.press('d'); await page.keyboard.press('ArrowLeft'); await check('a dropped step')
    // Undo, the way on and Finish all fit beside each other, with whatever the count still has room for.
    const row = await page.locator('#sum').evaluate((sum) => [...sum.children].filter((x) => x.checkVisibility()).map((x) => { const r = document.createRange(); r.selectNodeContents(x); const t = r.getBoundingClientRect(), b = x.getBoundingClientRect(); return [x.id, Math.min(t.left, b.left), Math.max(t.right, b.right)] }))
    assert.deepEqual(row.map(([id]) => id).filter(Boolean), ['undo', 'todo', 'done'])
    assert.ok(row.every(([, from], i) => !i || from >= row[i - 1][2]) && row.at(-1)[2] <= viewport.width, JSON.stringify(row))
    await page.locator('#whole').click(); await page.locator('#set button').first().click(); await page.locator('.wall').waitFor(); await check('every round')
    await page.locator('#views').selectOption('home'); await check('one screen'); await page.getByRole('button', { name: 'Compare from here' }).click(); await check('its start held'); await page.keyboard.press('End'); await check('two of its moments'); await page.locator('#whole').click()
    await page.keyboard.press('End'); await check('commits no picture shows')
    await page.locator('.rest button').first().click(); await page.keyboard.press('d'); await check('one of them dropped')
    await page.locator('.rest button').first().click(); await check('one of them')
    await page.locator('#done').click(); await check('finish')
    await page.context().close()
  }
})

test('nothing you press jumps about from step to step, and the start and now are the same size', { skip }, async () => {
  const page = await open({ width: 1280, height: 800 }), left = async (at) => Math.round((await page.locator(at).boundingBox()).x), places = []
  for (let n = 1; n <= 4; n++) {
    await page.keyboard.press('ArrowRight')
    if (n !== 3) places.push([await left('.swap [value=after]'), await left('#keep')])
  }
  assert.deepEqual(places, Array(3).fill(places[0]), 'Before, After and Keep stay under the pointer, however long the words beside them are')
  // A short run lies in the middle, under its picture.
  const ends = await page.evaluate(() => { const f = [...document.querySelectorAll('.frame')].map((x) => x.getBoundingClientRect()), b = document.querySelector('#scrub').getBoundingClientRect(); return [f[0].left - b.left, b.right - f.at(-1).right] })
  assert.ok(Math.abs(ends[0] - ends[1]) < 12, ends.join())
  await page.context().close()

  const phone = await open({ width: 390, height: 844 }), [start, now] = await phone.locator('#stage .shot, #stage .pic > img').evaluateAll((all) => all.map((x) => x.getBoundingClientRect()).filter((r) => r.width).map((r) => [Math.round(r.top), Math.round(r.height)]))
  assert.deepEqual(start, now)
  const [says, set] = await phone.evaluate(() => [document.querySelector('figure + figure figcaption > *'), document.querySelector('#set')].map((x) => { const r = document.createRange(); r.selectNodeContents(x); const t = r.getBoundingClientRect(); return [t.top, t.right, t.bottom] }))
  assert.ok(says[1] <= 390 && says[2] <= set[0], 'the caption does not run over the small pictures or off the page')
  await phone.context().close()
})
