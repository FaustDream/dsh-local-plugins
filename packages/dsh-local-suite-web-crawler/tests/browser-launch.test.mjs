import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { BrowserManager, buildBrowserLaunchArgs, clearStaleSessionTabs } from '../lib/cdp.mjs'

// 1. Launch args disable extensions and crash-restore bubble, preserving headless/background switches
const headedBg = buildBrowserLaunchArgs({ profileDir: '/tmp/p', debugPort: 9377, headless: false, background: true, startUrl: 'https://x.com/i/bookmarks' })
assert.ok(headedBg.includes('--disable-extensions'))
assert.ok(headedBg.includes('--disable-session-crashed-bubble'))
assert.ok(headedBg.includes('--window-position=-32000,-32000'))
assert.equal(headedBg[headedBg.length - 1], 'https://x.com/i/bookmarks')

const headlessArgs = buildBrowserLaunchArgs({ profileDir: '/tmp/p', debugPort: 9377, headless: true, background: false, startUrl: 'about:blank' })
assert.ok(headlessArgs.includes('--disable-extensions'))
assert.ok(headlessArgs.includes('--headless=new'))
assert.ok(!headlessArgs.includes('--window-position=-32000,-32000'))

// 2. Stale session tab files are removed on cold start without touching login/cookie/preference files
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-session-clean-'))
try {
  const def = path.join(tmp, 'Default')
  const ses = path.join(def, 'Sessions')
  fs.mkdirSync(ses, { recursive: true })
  for (const f of ['Session_123', 'Tabs_456']) fs.writeFileSync(path.join(ses, f), 'old')
  for (const f of ['Last Session', 'Current Tabs']) fs.writeFileSync(path.join(def, f), 'old')
  for (const keep of ['Preferences', 'Cookies', 'Login Data']) fs.writeFileSync(path.join(def, keep), 'keep')

  clearStaleSessionTabs(tmp)
  assert.deepEqual(fs.readdirSync(ses), [])
  for (const keep of ['Preferences', 'Cookies', 'Login Data']) {
    assert.equal(fs.readFileSync(path.join(def, keep), 'utf8'), 'keep')
  }

  // Missing directories must not throw
  clearStaleSessionTabs(path.join(tmp, 'nonexistent'))
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}

// 3. Existing browser reuse closes only extension landing pages, leaving X/GitHub tabs intact
const bm = new BrowserManager({ dataDir: os.tmpdir(), debugPort: 19377 })
const closed = []
const fakeCdp = {
  closed: false,
  async send(method, params) {
    if (method === 'Target.getTargets') {
      return {
        targetInfos: [
          { type: 'page', targetId: 'tm', url: 'https://www.tampermonkey.net/index.php?version=5.5.1&ext=iikm&updated=true#google_vignette' },
          { type: 'page', targetId: 'ab', url: 'https://getadblock.com/zh_CN/installed/?u=zpmzloi7brnl4695' },
          { type: 'page', targetId: 'x', url: 'https://x.com/i/history' },
          { type: 'worker', targetId: 'w', url: 'https://tampermonkey.net/worker' },
        ],
      }
    }
    if (method === 'Target.closeTarget') closed.push(params.targetId)
    return {}
  },
}
bm.connect = async () => { bm.cdp = fakeCdp; return fakeCdp }
await bm.closeExtensionLandingPages()
assert.deepEqual(closed, ['tm', 'ab'])

console.log('browser-launch tests passed')
