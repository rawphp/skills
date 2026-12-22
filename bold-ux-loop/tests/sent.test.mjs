// The page in the hands of somebody who did not run the loop: a copy made to send, and a page that lost its pictures. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser
before(async () => { if (!skip) browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' }) })
after(() => browser?.close())

// Every round adds a block to Home, all on the same lines of code. Menu never changes. Round 1 has a shot of its own.
function start() {
  const run = makeRun(), { repo, loop, base, commit } = run
  run.sha = [base, ...[1, 2, 3].map((n) => commit('index.html', `<p>${n}</p>`, `round ${n}`))]
  run.sha.forEach((s, i) => {
    mkdirSync(join(loop, 'frames', s), { recursive: true })
    writeFileSync(join(loop, 'frames', s, 'home.png'), png(960, 600, ...Array.from({ length: i }, (_, k) => [40 + k * 140, 60, 96, 60, 0])))
    writeFileSync(join(loop, 'frames', s, 'menu.png'), png(960, 600, [40, 400, 96, 60, 60]))
  })
  writeFileSync(join(loop, 'shots/round-01-dark mode.png'), png(480, 300, [0, 0, 200, 200, 30]))
  writeFileSync(join(loop, 'BRIEF.md'), 'private')
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }, { id: 'menu', name: 'Menu' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Bold UX loop log: Corner Shop (branch ux/bold-loop)\n\n' + run.sha.slice(1).map((s, i) => `## ${i + 1}: Title ${i + 1}\nCommit ${s}.\nWhat ${i + 1} did.\n`).join('\n'))
  return run
}
const build = (loop, ...flags) => { const built = node('timeline.mjs', loop, ...flags); assert.equal(built.status, 0, built.stderr + built.stdout); return built.stdout }
async function open(file) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage()
  page.on('pageerror', (e) => { throw e })
  await page.goto(pathToFileURL(file).href)
  return page
}
const broken = (page) => page.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth && i.checkVisibility()).length)

test('a copy to send unpacks to the page and its pictures, and nothing else of the run', async () => {
  const { loop, root } = start()
  const zip = build(loop, '--send').match(/^(.+\.zip)/m)[1]
  execFileSync('unzip', ['-q', zip, '-d', join(root, 'got')])
  const top = readdirSync(join(root, 'got')), dir = join(root, 'got', top[0])
  assert.equal(top.length, 1, 'one folder, so nothing is spilled where it is unpacked')
  assert.deepEqual(readdirSync(dir).sort(), ['Open this page.html', 'frames', 'shots'])
  assert.deepEqual(readFileSync(join(dir, 'shots/round-01-dark mode.png')), readFileSync(join(loop, 'shots/round-01-dark mode.png')))
  assert.equal(readdirSync(join(dir, 'frames'), { recursive: true }).filter((f) => f.endsWith('menu.png')).length, 1, 'a picture that stays the same goes along once')
  assert.ok(!readFileSync(join(dir, 'Open this page.html'), 'utf8').includes(root), 'no path of the machine it was made on')
  assert.ok(readFileSync(join(loop, 'timeline.html'), 'utf8').includes(root), 'the page in the loop folder stays the one for the owner')
})

test('somebody who gets the copy reads what it is, answers, and has a reply to send back', { skip }, async () => {
  const { loop, root, sha } = start()
  execFileSync('unzip', ['-q', build(loop, '--send').match(/^(.+\.zip)/m)[1], '-d', root])
  const page = await open(join(root, 'corner-shop', 'Open this page.html')), side = page.locator('#side')
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  assert.match(await side.innerText(), /What changed in Corner Shop[^]*Each change is a round[^]*send/)
  await page.keyboard.press('ArrowRight')
  assert.doesNotMatch(await page.locator('#review').innerText(), /work/, 'how hard it is to take out is not theirs to weigh')
  assert.equal(await broken(page), 0)
  await page.keyboard.press('k')
  await page.locator('#words').fill('Too loud'); await page.keyboard.press('Enter')
  await page.keyboard.press('d')
  await page.locator('#done').click()
  await page.locator('#copy').click()
  const says = await page.evaluate(() => navigator.clipboard.readText())
  assert.match(says, /Corner Shop[^]*Drop:\n- Round 2: Title 2[^]*Why: Too loud[^]*Keep:\n- Round 1: Title 1[^]*No answer[^\n]*:\n- Round 3/)
  assert.ok(says.includes(sha[2].slice(0, 12)) && says.includes('ux/bold-loop'), 'what the sender\'s agent needs')
  assert.match(await page.locator('#finish').innerText(), /whoever sent you this/)
  await page.context().close()
})

test('a page without its pictures says so, and what to do', { skip }, async () => {
  const { loop, root } = start()
  build(loop)
  copyFileSync(join(loop, 'timeline.html'), join(root, 'only.html'))
  const page = await open(join(root, 'only.html')), stage = page.locator('#stage')
  assert.equal(await page.locator('h1').innerText(), 'Corner Shop', 'the app by its name')
  await stage.getByText('unpack').waitFor()
  assert.equal(await broken(page), 0)
  await page.keyboard.press('ArrowRight')
  assert.match(await stage.innerText(), /pictures/)
  assert.match(await page.locator('#side').innerText(), /What 1 did/, 'the notes can still be read')
  assert.equal(await broken(page), 0)
  await page.context().close()
})

test('one missing picture says so in its place, and the others still show', { skip }, async () => {
  const { loop, sha } = start()
  build(loop)
  rmSync(join(loop, 'frames', sha[1], 'home.png')); rmSync(join(loop, 'frames', sha[2], 'home.png'))
  const page = await open(join(loop, 'timeline.html')), stage = page.locator('#stage')
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => document.querySelector('#stage .pic img')?.naturalWidth === 480) // the round's own shot stands in
  await page.keyboard.press('ArrowRight')
  await stage.getByText('is missing').waitFor()
  assert.equal(await stage.locator('.areas').count(), 0, 'no outlines around nothing')
  await page.keyboard.press('ArrowRight')
  await stage.getByText('from before is missing').waitFor()
  assert.equal(await stage.locator('.pic img').evaluate((i) => i.naturalWidth), 960)
  assert.equal(await stage.locator('.swap').count(), 0, 'nothing to switch to')
  assert.equal(await broken(page), 0)
  await page.context().close()
})
