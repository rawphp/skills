#!/usr/bin/env node
// Shoot every view in <loop>/views.mjs for the commit the app is serving now.
// Usage: capture.mjs <loop folder> [--worktree <path>]
// Writes <loop>/frames/<full sha>/<view id>.png. All views land or none do.
// Run once at setup (the start frame) and once after every commit on the branch.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fail, git, loadConfig, parseArgs } from './run.mjs'

const { loop, flags } = parseArgs(process.argv.slice(2), 'usage: capture.mjs <loop folder> [--worktree <path>]')
const config = await loadConfig(loop)
if (!config) fail(`no views.mjs in ${loop}; write it from assets/views.template.mjs`)
const worktree = flags.worktree ?? config.worktree
const views = config.views.filter((v) => !v.retired)
const badId = config.views.find((v, i) => !/^[a-z0-9-]+$/.test(v.id) || config.views.findIndex((o) => o.id === v.id) !== i)
if (badId) fail(`view id "${badId.id}" must be unique and use only a-z, 0-9 and -`)
if (git(worktree, 'status', '--porcelain')) fail('the worktree is dirty: a frame must belong to a commit')

const sha = git(worktree, 'rev-parse', 'HEAD')
const out = join(loop, 'frames', sha)
const tmp = `${out}.tmp`
rmSync(tmp, { recursive: true, force: true })
mkdirSync(tmp, { recursive: true })

function loadPlaywright() {
  const roots = [config.playwright, worktree, config.repo].filter(Boolean)
  for (const r of [worktree, config.repo].filter((d) => d && existsSync(d))) {
    for (const d of readdirSync(r)) if (existsSync(join(r, d, 'node_modules'))) roots.push(join(r, d))
  }
  try { roots.push(join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), '..')) } catch {}
  for (const root of roots) {
    const require = createRequire(join(root, 'x.js'))
    for (const name of ['playwright', 'playwright-core', '@playwright/test']) {
      try { return require(name) } catch {}
    }
  }
  fail('Playwright not found: set `playwright` in views.mjs to a folder whose node_modules has it')
}

// Two matching shots in a row mean the page has stopped moving.
async function shootSettled(page, file, options, id) {
  let last = await page.screenshot(options)
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(250)
    const next = await page.screenshot(options)
    if (next.equals(last)) return writeFileSync(file, next)
    last = next
  }
  writeFileSync(file, last)
  console.log(`WARN ${id} never stops moving: mask the moving part in views.mjs, or every step will read as a change`)
}

const failures = []
let browser, storageState
try {
  if (views.some((v) => !v.shoot)) {
    const { chromium } = loadPlaywright()
    browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }))
    // The first screenshot after a cold launch can come out tiled at 2x (Chrome 159). Spend it here.
    const warm = await browser.newContext()
    await (await warm.newPage()).screenshot()
    await warm.close()
    if (config.prepare) {
      const context = await browser.newContext({ baseURL: config.baseUrl })
      await config.prepare({ page: await context.newPage() })
      storageState = await context.storageState()
      await context.close()
    }
  }
  for (const v of views) {
    const file = join(tmp, `${v.id}.png`)
    try {
      if (v.shoot) await v.shoot(file)
      else {
        const context = await browser.newContext({
          baseURL: config.baseUrl, storageState, reducedMotion: 'reduce', colorScheme: v.theme ?? 'light',
          viewport: { width: v.width ?? 1280, height: v.height ?? 800 }, deviceScaleFactor: 2,
        })
        const page = await context.newPage()
        const response = await page.goto(v.path)
        if (response && response.status() >= 400) throw new Error(`${v.path} answered ${response.status()}`)
        // Apps that poll never go idle; `ready` is the real signal, this is only a settle.
        await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
        if (v.open) await v.open(page)
        if (v.ready) await page.waitForSelector(v.ready)
        await page.evaluate(() => document.fonts.ready.then(() => {}))
        await shootSettled(page, file, { fullPage: !!v.fullPage, animations: 'disabled', mask: (v.mask ?? []).map((s) => page.locator(s)) }, v.id)
        await context.close()
      }
      if (!existsSync(file) || !statSync(file).size) throw new Error('no image was written')
    } catch (e) { failures.push(`${v.id}: ${e.message.split('\n')[0]}`) }
  }
} finally { await browser?.close() }

if (failures.length) {
  rmSync(tmp, { recursive: true, force: true })
  fail(`${sha.slice(0, 9)}: ${failures.length} of ${views.length} views\n  ${failures.join('\n  ')}`)
}
rmSync(out, { recursive: true, force: true })
renameSync(tmp, out)
console.log(`PASS ${sha.slice(0, 9)}: ${views.length} views in ${out}`)
