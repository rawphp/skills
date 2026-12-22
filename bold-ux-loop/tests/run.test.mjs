// node --test tests/   (capture test needs PLAYWRIGHT_DIR=<folder whose node_modules has playwright>)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { parseLog } from '../scripts/run.mjs'
import { data, makeRun, node, page, png, script } from './made-up.mjs'

test('parseLog reads the wordings past runs used', () => {
  const [a, b] = parseLog('# T\n\n## 1: First\nCommit `abc1234`. Screens: Home, `x.ts`. Shots: s.png\nWhy it changed.\nLoose ends from 1:\n- one\n\n## 2: Second\nCommit def5678.\nBody.\nShots: `round-02-before.png` (`Total` (old) off screen), `round-02-after-phone.png` (same, at 390).\n')
  assert.deepEqual(a, { n: 1, title: 'First', sha: 'abc1234', screens: 'Home, `x.ts`.', what: 'Why it changed.', loose: '- one', told: {} })
  assert.equal(b.sha, 'def5678')
  assert.equal(b.what, 'Body.')
  assert.deepEqual(b.told, { before: '`Total` (old) off screen', 'after-phone': 'Same, at 390' })
})

test('an old run: repo and branch inferred, own shots used, drop makes a branch', () => {
  const { repo, loop, git, commit, base } = makeRun()
  const one = commit('index.html', page('New', 'one'), 'round one')
  const two = commit('other.html', 'x </script> y', 'round two')
  const fix = commit('index.html', page('New', 'fixed'), 'fix a row')
  const three = commit('index.html', page('Newest', 'fixed'), 'round three')
  writeFileSync(join(loop, 'RUNBOOK.md'), `Worktree \`${repo}/.worktrees/gone\`, branch \`ux/bold-loop\` off main\n`)
  writeFileSync(join(loop, 'LOG.md'), `# Loop\n\n## 1: One\nCommit ${one.slice(0, 7)}. Screens: Home.\nWhat </script> one.\n\n## 2: Two\nCommit ${two.slice(0, 7)}.\nWhat two.\n\n## 3: Three\nCommit ${three.slice(0, 7)}.\nWhat three.\n`)
  for (const f of ['round-01-before.png', 'round-01-after.png', 'round-02-after.png', 'round-03-zz.png', 'round-03-walk.png']) writeFileSync(join(loop, 'shots', f), f)

  const built = node('timeline.mjs', loop)
  assert.equal(built.status, 0, built.stderr + built.stdout)
  const d = data(loop)
  assert.equal(d.branch, 'ux/bold-loop')
  assert.deepEqual(d.steps.map((s) => s.kind), ['start', 'round', 'round', 'extra', 'round'])
  assert.equal(d.steps[0].sha, base)
  assert.equal(d.steps[1].url, `https://github.com/acme/app/commit/${one}`)
  assert.equal(d.steps[1].pushed, false)
  assert.deepEqual(d.views[0].frames.map((f) => f?.src), ['shots/round-01-before.png', 'shots/round-01-after.png', 'shots/round-02-after.png', undefined, 'shots/round-03-zz.png'])
  assert.deepEqual(d.steps[2].clash, [])
  assert.deepEqual(d.steps[1].clash, ['index.html'])
  assert.deepEqual([d.steps[1].blockers, d.steps[1].along, d.steps[1].places], [[4], [4], 1], 'the fix is in the same file but on another line, so it is not in the way')

  const clash = node('drop.mjs', loop, one.slice(0, 9))
  assert.equal(clash.status, 1)
  assert.match(clash.stderr, /index\.html[\s\S]*round three/)
  assert.throws(() => git('rev-parse', '--verify', '-q', 'ux/bold-loop-picked'))

  const ok = node('drop.mjs', loop, one.slice(0, 9), three.slice(0, 9), two.slice(0, 9))
  assert.equal(ok.status, 0, ok.stderr)
  assert.equal(git('show', 'ux/bold-loop-picked:index.html'), page('Old', 'fixed').trim())
  assert.throws(() => git('show', 'ux/bold-loop-picked:other.html'))
  assert.equal(git('rev-parse', 'ux/bold-loop'), three)
  assert.equal(git('status', '--porcelain'), '')
  assert.match(node('drop.mjs', loop, two).stderr, /already exists/)

  node('timeline.mjs', loop, '--branch', 'ux/bold-loop-picked')
  const after = data(loop)
  assert.equal(after.steps.filter((s) => s.kind === 'revert').length, 3)
  assert.ok(after.steps[1].gone > 0)
  assert.equal(fix, after.steps[3].sha)
})

test('a loop folder inside the repo still names files from the repo root', () => {
  const { repo, git, commit } = makeRun()
  const loop = join(repo, 'output/loop')
  mkdirSync(join(loop, 'shots'), { recursive: true })
  writeFileSync(join(repo, '.git/info/exclude'), 'output/\n')
  const one = commit('docs/a.txt', 'one\n', 'round one'), two = commit('docs/a.txt', 'two\n', 'round two')
  writeFileSync(join(loop, 'LOG.md'), `# Loop\n\n## 1: One\nCommit ${one}.\nA.\n\n## 2: Two\nCommit ${two}.\nB.\n`)
  writeFileSync(join(loop, 'shots', 'round-01-after.png'), 'x')
  const r = node('timeline.mjs', loop)
  assert.equal(r.status, 0, r.stderr)
  const { steps } = data(loop)
  assert.deepEqual(steps[1].clash, ['docs/a.txt'])
  assert.deepEqual(steps[1].blockers, [2])
  assert.equal(git('status', '--porcelain'), '')
})

test('the build says where a picture changed, and reuses its answers', () => {
  const { loop, git, commit, base } = makeRun()
  const shots = [[base, png(960, 600)], [commit('a.txt', 'a', 'one'), png(960, 600, [480, 300, 120, 60, 0])], [commit('b.txt', 'b', 'two'), png(960, 600, [480, 300, 120, 60, 4])], [commit('c.txt', 'c', 'three'), png(960, 800, [480, 300, 120, 60, 4])]]
  writeFileSync(join(loop, 'LOG.md'), `# Loop\n\n## 1: One\nCommit ${shots[1][0]}.\nA.\n`)
  for (const [sha, picture] of shots) { mkdirSync(join(loop, 'frames', sha), { recursive: true }); writeFileSync(join(loop, 'frames', sha, 'home.png'), picture) }
  const build = () => { const r = node('timeline.mjs', loop, '--repo', join(loop, '../app'), '--branch', 'ux/bold-loop', '--base', base); assert.equal(r.status, 0, r.stderr); return data(loop) }
  const d = build(), f = d.views[0].frames, between = (a, b) => d.changes[`${f[a].hash} ${f[b].hash}`]
  assert.deepEqual(between(0, 1), { area: 0.0125, boxes: [[0.5, 0.5, 0.125, 0.1]], gone: [], was: [], moved: [] })
  assert.deepEqual(between(1, 2).boxes, [], 'a shade nobody can see is not a change')
  assert.deepEqual(between(2, 3).boxes, [[0, 0.75, 1, 0.25]], 'the page grew at the bottom')

  // An answer from the last build is kept, so only new pictures cost time.
  const file = join(loop, 'timeline.html')
  writeFileSync(file, readFileSync(file, 'utf8').replace('"area":0.0125', '"area":0.77'))
  assert.equal(Object.values(build().changes)[0].area, 0.77)
})

test('the build says how big a hand merge is, and what else to drop so that none is needed', () => {
  const { repo, loop, git, commit } = makeRun()
  const rows = (o) => Array.from({ length: 40 }, (_, i) => o[i] ?? `row ${i}`).join('\n') + '\n'
  commit('a.txt', rows({}), 'list')
  const start = commit('b.txt', 'b\n', 'more')
  const edits = [{ 5: 'one', 30: 'one' }, { 5: 'two', 30: 'one' }, { 5: 'two', 30: 'one', 18: 'three' }, { 5: 'two', 30: 'four', 18: 'three' }]
  const sha = edits.map((o, i) => commit('a.txt', rows(o), `round ${i + 1}`))
  git('switch', '-qc', 'side'); commit('a.txt', rows({ ...edits[3], 18: 'side' }), 'on the side')
  git('switch', '-q', 'ux/bold-loop'); git('merge', '-q', '--no-ff', '-m', 'merge side', 'side')
  writeFileSync(join(loop, 'LOG.md'), '# Loop\n\n' + sha.map((s, i) => `## ${i + 1}: R${i + 1}\nCommit ${s}.\nWhat.\n`).join('\n'))
  writeFileSync(join(loop, 'shots', 'round-01-after.png'), 'x')
  const r = node('timeline.mjs', loop, '--repo', repo, '--branch', 'ux/bold-loop', '--base', start)
  assert.equal(r.status, 0, r.stderr)
  const [, one, two, three, four] = data(loop).steps
  assert.deepEqual([one.places, one.blockers, one.along], [2, [2, 4], [2, 4]], 'round 3 is in the same file, not in the way')
  assert.deepEqual([two.places, two.along], [0, []])
  assert.deepEqual([three.places, three.blockers, three.along], [1, [5], null], 'a merge cannot be dropped, so nothing makes it come out cleanly')
  assert.deepEqual(four.along, [])
  assert.equal(node('drop.mjs', loop, sha[0], '--repo', repo, '--branch', 'ux/bold-loop').status, 1)
  const drop = node('drop.mjs', loop, sha[0], sha[1], sha[3], '--repo', repo, '--branch', 'ux/bold-loop', '--as', 'three')
  assert.equal(drop.status, 0, 'what the page promises is what drop.mjs does: ' + drop.stderr)
})

test('a rebased round is matched by subject', () => {
  const { repo, loop, git, commit } = makeRun()
  const old = commit('a.txt', 'a', 'round one')
  git('commit', '-q', '--amend', '--date=2020-01-01T00:00:00Z', '-m', 'round one')
  writeFileSync(join(loop, 'LOG.md'), `# Loop\n\n## 1: One\nCommit ${old.slice(0, 9)}.\nWhat.\n`)
  writeFileSync(join(loop, 'shots', 'round-01-after.png'), 'x')
  const r = node('timeline.mjs', loop, '--repo', repo, '--branch', 'ux/bold-loop', '--base', 'main')
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(data(loop).steps.map((s) => [s.kind, s.n]), [['start', null], ['round', 1]])
})

test('a new run: every view shot per commit, and verify.sh wants the frames', { skip: !process.env.PLAYWRIGHT_DIR }, async () => {
  const { repo, loop, git, commit, base } = makeRun()
  const server = createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(readFileSync(join(repo, 'index.html'))) })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}`
  // Async, so this process can still answer the page requests.
  const { promisify } = await import('node:util')
  const { execFile } = await import('node:child_process')
  const run = (cmd, ...a) => promisify(execFile)(cmd, a).then((r) => ({ status: 0, ...r }), (e) => ({ status: e.code, stdout: e.stdout, stderr: e.stderr }))
  const config = (extra = '') => writeFileSync(join(loop, 'views.mjs'), `export default { repo: ${JSON.stringify(repo)}, worktree: ${JSON.stringify(repo)}, branch: 'ux/bold-loop', base: '${base}', baseUrl: '${url}', playwright: ${JSON.stringify(process.env.PLAYWRIGHT_DIR)}, views: [
    { id: 'home', name: 'Home', path: '/', ready: 'h1' }, { id: 'phone', name: 'Phone', path: '/', width: 390, height: 844 }${extra}] }`)
  try {
    config()
    writeFileSync(join(loop, 'LOG.md'), '# Loop\n')
    let r = await run('node', script('capture.mjs'), loop)
    assert.equal(r.status, 0, r.stderr)
    r = await run('node', script('timeline.mjs'), loop)
    assert.equal(r.status, 0, r.stderr + r.stdout)
    assert.equal(data(loop).steps.length, 1)

    writeFileSync(join(repo, 'index.html'), page('New', 'one'))
    assert.match((await run('node', script('capture.mjs'), loop)).stderr, /dirty/)
    const one = commit('index.html', page('New', 'one'), 'round one')
    writeFileSync(join(loop, 'LOG.md'), `# Loop\n\n## 1: One\nCommit ${one.slice(0, 9)}. Screens: Home.\nWhat.\n`)
    git('update-ref', 'refs/remotes/origin/main', base)
    assert.match((await run('bash', script('verify.sh'), repo, join(loop, 'LOG.md'), '1', url)).stdout, /frames=0[\s\S]*FAIL/)

    config(`, { id: 'bad', name: 'Bad', path: '/', open: () => { throw new Error('no such button') } }`)
    r = await run('node', script('capture.mjs'), loop)
    assert.equal(r.status, 1)
    assert.match(r.stderr, /bad: no such button/)
    assert.deepEqual(readdirSync(join(loop, 'frames')), [base])

    config()
    assert.equal((await run('node', script('capture.mjs'), loop)).status, 0)
    assert.match((await run('bash', script('verify.sh'), repo, join(loop, 'LOG.md'), '1', url)).stdout, /frames=2[\s\S]*PASS/)

    const two = commit('unseen.txt', 'x', 'round two')
    assert.equal((await run('node', script('capture.mjs'), loop)).status, 0)
    writeFileSync(join(loop, 'LOG.md'), readFileSync(join(loop, 'LOG.md'), 'utf8') + `\n## 2: Two\nCommit ${two.slice(0, 9)}.\nWhat.\n`)
    r = await run('node', script('timeline.mjs'), loop)
    const [home] = data(loop).views
    assert.equal(home.name, 'Home')
    assert.notEqual(home.frames[0].hash, home.frames[1].hash)
    assert.equal(home.frames[1].hash, home.frames[2].hash, 'an unchanged screen gives an identical picture')
    if (process.env.KEEP) cpSync(loop, process.env.KEEP, { recursive: true })
  } finally { server.close() }
})
