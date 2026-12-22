// The way back: a review is sent, carried out on a new branch, and the page is opened again. Needs PLAYWRIGHT_DIR, as viewer.test.mjs does.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { data, makeRun, node, png } from './made-up.mjs'

const skip = !process.env.PLAYWRIGHT_DIR
let browser
before(async () => { if (!skip) browser = await createRequire(join(process.env.PLAYWRIGHT_DIR, 'x.js'))('playwright').chromium.launch({ channel: 'chrome' }) })
after(() => browser?.close())

const A = [96, 60, 96, 60, 0], B = [700, 60, 96, 60, 0], C = [96, 400, 96, 60, 0], C2 = [96, 400, 96, 60, 150], A2 = [96, 60, 200, 60, 0]
const build = (loop, ...flags) => { const r = node('timeline.mjs', loop, ...flags); assert.equal(r.status, 0, r.stderr + r.stdout); return r.stdout }

test('after the review is carried out, the page answers it: what went, what changed, what was not done, and what is left to look at', { skip }, async () => {
  const { repo, loop, git, commit, base } = makeRun(), frame = (sha, ...blocks) => { mkdirSync(join(loop, 'frames', sha), { recursive: true }); writeFileSync(join(loop, 'frames', sha, 'home.png'), png(960, 600, ...blocks)) }
  const sha = [base, ...[1, 2, 3].map((n) => commit(`${n}.txt`, 'x', `round ${n}`))]
  ;[[], [A], [A, B], [A, B, C]].forEach((blocks, i) => frame(sha[i], ...blocks))
  writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', views: [{ id: 'home', name: 'Home' }] }`)
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + [1, 2, 3].map((n) => `## ${n}: Title ${n}\nCommit ${sha[n]}. Screens: home.\nWhat.\n`).join('\n'))
  build(loop)

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  await context.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text } } }))
  const page = await context.newPage(), side = page.locator('#side'), url = pathToFileURL(join(loop, 'timeline.html')).href
  page.on('pageerror', (e) => { throw e })
  const say = async (text, key) => { await page.locator('#words').fill(text); await page.keyboard.press('Enter'); await page.keyboard.press(key) }
  const copied = async () => { await page.locator('#copy').click(); return page.evaluate(() => window.copied) }
  await page.goto(url)
  await page.keyboard.press('ArrowRight')
  await say('Bigger', 'k'); await say('Nobody needs it', 'd'); await say('Make it grey', 'k')

  // Carried out as the request and references/viewer.md say, but for one change that is forgotten.
  execFileSync('sh', ['-c', (await copied()).match(/^node .*$/m)[0]])
  git('switch', '-q', 'ux/bold-loop-picked')
  frame(git('rev-parse', 'HEAD'), A, C)
  const change = (n, subject) => { writeFileSync(join(repo, `change-${n}.txt`), 'x'); git('add', '.'); git('commit', '-qm', subject, '-m', `This changes commit ${sha[n]}.`); return git('rev-parse', 'HEAD') }
  frame(change(3, 'The block is grey'), A, C2)
  assert.match(build(loop), /--branch ux\/bold-loop-picked/, 'a rebuild of the old branch would ask for the same again, so it says where the new one is')
  build(loop, '--branch', 'ux/bold-loop-picked')

  // The page is still open: it offers the answer, and does not swap one review for another by itself.
  await page.keyboard.press('Escape')
  await page.evaluate(() => dispatchEvent(new Event('focus')))
  await page.locator('#live', { hasText: 'Your review has been carried out' }).locator('button').click()
  await side.locator('.done').first().waitFor()
  assert.equal(await side.locator('h2').textContent(), '1 taken out, 1 changed, 1 not done'.replaceAll(/ (?!\d)/g, '\u00a0'))
  assert.match(await side.locator('.done', { hasText: 'Title 2' }).innerText(), /Nobody needs it/)
  assert.match(await side.locator('.done', { hasText: 'Title 3' }).innerText(), /Make it grey[^]*The block is grey/)
  assert.match(await side.locator('h3', { hasText: 'Not done' }).locator('+ ul').innerText(), /Title 1[^]*Bigger/)
  assert.match(await page.locator('#dropsum').textContent(), /2 of 3 decided/, 'nothing is asked twice')
  // The picture is from before the review and now, and a press on what went brings its place up.
  assert.match(await page.locator('.divider').innerText(), /Before\s*↔\s*Now/)
  await side.locator('.done', { hasText: 'Title 2' }).click()
  const cut = await page.locator('#stage').evaluate((e) => e.cut)
  assert.ok(cut > .7 && cut < .85, 'the line stands at the place of round 2: ' + cut)

  await page.locator('#todo').click()
  assert.match(await side.innerText(), /^Your change[^]*The block is grey[^]*Make it grey/)
  await page.keyboard.press('k')
  const second = await copied()
  assert.match(second, /Bigger/)
  assert.doesNotMatch(second, /Make it grey|Nobody needs it/, 'what was done is not asked again')

  // The forgotten one follows, and the loop branch is moved up to the new one, as for an open pull request.
  frame(change(1, 'The block is bigger'), A2, C2)
  git('branch', '-f', 'ux/bold-loop', 'ux/bold-loop-picked')
  build(loop, '--branch', 'ux/bold-loop-picked')
  assert.equal(data(loop).review.at, 3, 'it is still known where the review was')
  await page.reload()
  assert.match(await side.innerText(), /The block is bigger[^]*Bigger/, 'on to the one that is new')
  await page.keyboard.press('k')
  assert.equal(await page.locator('#finish h2').textContent(), 'Your review is done')
  assert.match(await copied(), /ux\/bold-loop-picked[^]*pull request/)
  await context.close()

  // Somebody else's browser has none of the words, and still says what was done.
  const other = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await other.goto(url)
  assert.equal(await other.locator('#side h2').textContent(), '1 taken out, 2 changed'.replaceAll(/ (?!\d)/g, '\u00a0'))
  await other.context().close()
})
