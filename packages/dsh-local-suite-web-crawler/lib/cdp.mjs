// Dedicated Chromium/Edge browser lifecycle + CDP connection over MiniWebSocket.
// Uses its own --user-data-dir (never the user's daily browser profile).
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { spawn, execFile } from 'node:child_process'
import { MiniWebSocket } from './ws.mjs'

export function httpJson(port, reqPath, method = 'GET', timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(JSON.parse(text)) } catch { resolve(text) }
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${text.slice(0, 200)}`))
        }
      })
    })
    req.setTimeout(timeoutMs, () => req.destroy(new Error('HTTP timeout')))
    req.once('error', reject)
    req.end()
  })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Extension landing/update pages must not stay open as normal tabs in the crawler browser.
const EXTENSION_LANDING_URL = /^https?:\/\/(?:www\.)?(?:tampermonkey\.net|getadblock\.com)(?:\/|$)/i

export function buildBrowserLaunchArgs({ profileDir, debugPort, headless, background, startUrl }) {
  const args = [
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-session-crashed-bubble',
    '--disable-blink-features=AutomationControlled',
    '--disable-features=TranslateUI,CalculateNativeWinOcclusion',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--window-size=1440,1000',
    '--lang=zh-CN',
    '--new-window',
  ]
  if (headless) args.push('--headless=new', '--disable-gpu')
  else if (background) args.push('--window-position=-32000,-32000')
  args.push(startUrl)
  return args
}

export function clearStaleSessionTabs(profileDir) {
  // Saved session tabs survive uninstalling extensions and get restored as plain web pages.
  // Only called on cold start (when no browser is listening on our debug port). Cookies/Login Data are untouched.
  for (const dir of [path.join(profileDir, 'Default', 'Sessions'), path.join(profileDir, 'Default')]) {
    let names = []
    try { names = fs.readdirSync(dir) } catch { continue }
    for (const name of names) {
      const isSessionFile = dir.endsWith('Sessions')
        ? /^(?:Session|Tabs)_/.test(name)
        : /^(?:Last Session|Last Tabs|Current Session|Current Tabs)$/.test(name)
      if (!isSessionFile) continue
      try { fs.rmSync(path.join(dir, name), { force: true }) } catch {}
    }
  }
}

export class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl
    this.ws = null
    this.nextId = 1
    this.pending = new Map()
    this.closed = false
  }

  async connect() {
    this.ws = new MiniWebSocket(this.wsUrl)
    this.ws.on('message', (raw) => {
      let msg
      try { msg = JSON.parse(raw) } catch { return }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(`${msg.error.message || 'CDP error'} (${msg.error.code || ''})`))
        else resolve(msg.result)
      }
    })
    this.ws.on('close', () => {
      this.closed = true
      for (const { reject } of this.pending.values()) reject(new Error('CDP connection closed'))
      this.pending.clear()
    })
    await this.ws.connect()
    return this
  }

  send(method, params = {}, sessionId) {
    if (!this.ws || this.closed) return Promise.reject(new Error('CDP not connected'))
    const id = this.nextId++
    const payload = { id, method, params }
    if (sessionId) payload.sessionId = sessionId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      try { this.ws.send(JSON.stringify(payload)) } catch (err) {
        this.pending.delete(id)
        reject(err)
      }
    })
  }

  close() {
    this.closed = true
    this.ws?.close()
  }
}

export function findBrowserExecutable(configuredPath = '') {
  const candidates = [
    configuredPath,
    process.env.X_CRAWLER_BROWSER,
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Microsoft\\Edge\\Application\\msedge.exe') : '',
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Microsoft\\Edge\\Application\\msedge.exe') : '',
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Google\\Chrome\\Application\\chrome.exe') : '',
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Google\\Chrome\\Application\\chrome.exe') : '',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe') : '',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean)
  for (const p of candidates) {
    try { if (fs.existsSync(p)) return p } catch {}
  }
  return ''
}

export class BrowserManager {
  constructor({ dataDir, debugPort = 9377, browserPath = '', headless = false, background = true }) {
    this.dataDir = path.resolve(dataDir)
    this.profileDir = path.join(this.dataDir, 'browser-profile')
    this.debugPort = Number(debugPort) || 9377
    this.browserPath = browserPath
    this.headless = headless
    this.background = background
    this.cdp = null
    this.targetId = null
    this.sessionId = null
  }

  async versionInfo() {
    try { return await httpJson(this.debugPort, '/json/version') } catch { return null }
  }

  isRunning() {
    return this.versionInfo().then(Boolean)
  }

  async launch({ headless = this.headless, background = this.background, startUrl = 'about:blank' } = {}) {
    fs.mkdirSync(this.profileDir, { recursive: true })
    const existing = await this.versionInfo()
    if (existing) {
      // A browser with our debug port is already running; sync mode flags and visibility.
      this.headless = headless
      this.background = background
      await this.closeExtensionLandingPages()
      if (background && !headless) await this.hideWindow()
      return existing
    }
    const exe = findBrowserExecutable(this.browserPath)
    if (!exe) throw new Error('未找到可用的 Edge/Chrome 浏览器，请在 settings 中配置 browserPath。')
    clearStaleSessionTabs(this.profileDir)
    const args = buildBrowserLaunchArgs({
      profileDir: this.profileDir,
      debugPort: this.debugPort,
      headless,
      background,
      startUrl,
    })
    const child = spawn(exe, args, { detached: true, stdio: 'ignore' })
    child.unref()
    this.headless = headless
    this.background = background
    const deadline = Date.now() + 25000
    while (Date.now() < deadline) {
      await sleep(400)
      const info = await this.versionInfo()
      if (info?.webSocketDebuggerUrl) {
        await this.closeExtensionLandingPages()
        if (background && !headless) await this.hideWindow()
        return info
      }
    }
    throw new Error(`浏览器启动超时（调试端口 ${this.debugPort} 未就绪）。`)
  }

  async closeExtensionLandingPages() {
    try {
      await this.connect()
      const { targetInfos } = await this.cdp.send('Target.getTargets')
      for (const t of targetInfos || []) {
        if (t.type === 'page' && EXTENSION_LANDING_URL.test(t.url || '')) {
          await this.cdp.send('Target.closeTarget', { targetId: t.targetId }).catch(() => {})
        }
      }
    } catch {}
  }

  async connect() {
    if (this.cdp && !this.cdp.closed) return this.cdp
    const info = await this.versionInfo()
    if (!info?.webSocketDebuggerUrl) throw new Error('浏览器未启动或调试端口不可达。')
    this.cdp = await new CdpClient(info.webSocketDebuggerUrl).connect()
    return this.cdp
  }

  async getPageSession(urlIncludes = '') {
    await this.connect()
    const { targetInfos } = await this.cdp.send('Target.getTargets')
    const pages = (targetInfos || []).filter((t) => t.type === 'page')
    let target = (urlIncludes && pages.find((t) => (t.url || '').includes(urlIncludes))) || pages[0]
    if (!target) {
      target = await this.cdp.send('Target.createTarget', { url: 'about:blank' })
      this.targetId = target.targetId
    } else {
      this.targetId = target.targetId
    }
    const { sessionId } = await this.cdp.send('Target.attachToTarget', { targetId: this.targetId, flatten: true })
    await this.cdp.send('Page.enable', {}, sessionId).catch(() => {})
    await this.cdp.send('Runtime.enable', {}, sessionId).catch(() => {})
    this.sessionId = sessionId
    return sessionId
  }

  async eval(expression) {
    if (!this.sessionId) await this.getPageSession()
    const res = await this.cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    }, this.sessionId)
    if (res.exceptionDetails) {
      const text = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Page evaluate failed'
      throw new Error(text)
    }
    return res.result?.value
  }

  async navigate(url) {
    if (!this.sessionId) await this.getPageSession()
    await this.cdp.send('Page.navigate', { url }, this.sessionId)
  }

  async minimizeWindow() {
    try {
      if (this.background) return await this.hideWindow()
      const sid = this.sessionId || await this.getPageSession()
      // Keep the page rendering virtually visible even when minimized (X virtualizes its timeline)
      await keepPageActive(this.cdp, sid)
      const { windowId } = await this.cdp.send('Browser.getWindowForTarget', { targetId: this.targetId })
      if (windowId) await this.cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } })
    } catch {}
  }

  /** Move all browser windows off-screen: real headed Chromium, zero visible window or focus steal. */
  async hideWindow() {
    if (this.headless) return
    try {
      await this.connect()
      for (const windowId of await this._windowIds()) {
        await this.cdp.send('Browser.setWindowBounds', {
          windowId,
          bounds: { left: -32000, top: -32000, width: 1440, height: 1000, windowState: 'normal' },
        }).catch(() => {})
      }
    } catch {}
  }

  /** Restore the browser window on screen for interactive login, then call hideWindow() when done. */
  async showWindow() {
    try {
      await this.connect()
      for (const windowId of await this._windowIds()) {
        await this.cdp.send('Browser.setWindowBounds', {
          windowId,
          bounds: { left: 80, top: 60, width: 1100, height: 860, windowState: 'normal' },
        }).catch(() => {})
      }
    } catch {}
  }

  async _windowIds() {
    try {
      const { windowInfos } = await this.cdp.send('Browser.getWindowForTargets')
      if (Array.isArray(windowInfos) && windowInfos.length) return windowInfos.map(w => w.windowId).filter(Boolean)
    } catch {}
    try {
      const { targetInfos } = await this.cdp.send('Target.getTargets')
      const page = (targetInfos || []).find(t => t.type === 'page')
      if (page) {
        const { windowId } = await this.cdp.send('Browser.getWindowForTarget', { targetId: page.targetId })
        if (windowId) return [windowId]
      }
    } catch {}
    return []
  }

  /** Create an invisible/background tab with active rendering, without activating or focusing it. */
  async createBackgroundPage(url = 'about:blank', hook = '') {
    await this.connect()
    const { targetId } = await this.cdp.send('Target.createTarget', { url: 'about:blank', background: true })
    const { sessionId } = await this.cdp.send('Target.attachToTarget', { targetId, flatten: true })
    await this.cdp.send('Page.enable', {}, sessionId).catch(() => {})
    await this.cdp.send('Runtime.enable', {}, sessionId).catch(() => {})
    if (hook) await this.cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: hook }, sessionId).catch(() => {})
    await keepPageActive(this.cdp, sessionId)
    const evalJs = async (expression) => {
      const r = await this.cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'Page evaluate failed')
      return r.result?.value
    }
    const navigate = async (targetUrl) => {
      await this.cdp.send('Page.navigate', { url: targetUrl }, sessionId)
      await keepPageActive(this.cdp, sessionId)
    }
    const close = async () => {
      await this.cdp?.send('Target.closeTarget', { targetId }).catch(() => {})
    }
    if (url && url !== 'about:blank') await navigate(url)
    return { targetId, sessionId, evalJs, navigate, close }
  }

  async relaunch({ headless }) {
    try { if (this.cdp && !this.cdp.closed) await this.cdp.send('Browser.close') } catch {}
    this.cdp?.close()
    this.cdp = null
    this.sessionId = null
    const deadline = Date.now() + 10000
    while (Date.now() < deadline) {
      if (!(await this.versionInfo())) break
      await sleep(400)
    }
    // Fallback kill only processes using our dedicated user-data-dir
    try {
      await new Promise((resolve) => {
        execFile('powershell.exe', [
          '-NoProfile', '-Command',
          `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*--remote-debugging-port=${this.debugPort}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
        ], () => resolve())
      })
    } catch {}
    return this.launch({ headless, background: false })
  }

  async close() {
    try { if (this.cdp && !this.cdp.closed) await this.cdp.send('Browser.close') } catch {}
    this.cdp?.close()
    this.cdp = null
    this.sessionId = null
  }
}

async function keepPageActive(cdp, sessionId) {
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId).catch(() => {})
  await cdp.send('Page.setWebLifecycleState', { state: 'active' }, sessionId).catch(() => {})
}
