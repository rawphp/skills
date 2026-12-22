// The fixed views of this run. capture.mjs shoots each one at the start and after every commit.
// Keep ids stable: the viewer joins frames across time by id.
export default {
  repo: '/abs/primary/checkout', // still there after the worktree is removed
  worktree: '/abs/worktree',
  branch: 'ux/bold-loop',
  base: '<full sha the branch was cut from>',
  baseUrl: 'http://127.0.0.1:5333',
  // playwright: '/abs/folder', // only when capture.mjs cannot find Playwright itself

  // Sign in once; cookies and localStorage carry into every view.
  async prepare({ page }) {
    await page.goto('/login')
    await page.getByLabel('Email').fill('demo@example.test')
    await page.getByLabel('Password').fill('password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL('**/home')
  },

  views: [
    { id: 'home', name: 'Home', path: '/home', ready: 'main h1' },
    { id: 'home-phone', name: 'Home, phone', path: '/home', width: 390, height: 844, ready: 'main h1' },
    // open: reach a state behind a click. mask: cover clocks and "3 min ago" text, which would read as a change.
    { id: 'search', name: 'Search open', path: '/home', open: (page) => page.keyboard.press('Meta+k'), ready: '[role=dialog]', mask: ['time'] },
    // Also: theme: 'dark', fullPage: true, retired: true (stop shooting it, keep its history).
    // Not a web page? shoot: (file) => write a PNG to `file` yourself (e.g. xcrun simctl io <udid> screenshot).
  ],
}
