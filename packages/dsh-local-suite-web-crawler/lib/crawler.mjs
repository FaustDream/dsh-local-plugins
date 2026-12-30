import fs from 'node:fs'
import path from 'node:path'
import { BrowserManager } from './cdp.mjs'
import { ImageDownloader, detectSystemProxy } from './images.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const DEFAULTS = {
  // X blocks --headless with HTTP 403, so default to a real (headed) Chromium kept off-screen
  headless: false,
  background: true, // off-screen window: no visible window, no focus steal, still passes X bot checks
  backgroundIdleCloseMs: 5 * 60 * 1000, // auto-close hidden browser after this idle time
  minimizeWindow: false,
  mode: 'sync', // 'sync' | 'incremental' | 'full'
  limit: 0, // 0 = unlimited
  stopAfterKnown: 25, // incremental: stop after this many consecutive already-known posts
  maxStagnant: 12,
  scrollDelayMs: 1100,
  maxRounds: 200,
  loginWaitMs: 120000,
  downloadImages: true,
  githubToken: '', // optional PAT; falls back to env GITHUB_TOKEN / `gh auth token`
  maxImagesPerPost: 12,
  imageConcurrency: 4,
  maxImageBytes: 12 * 1024 * 1024,
  proxy: '', // empty = auto-detect Windows system proxy
}

const PAGE_STATE_JS = `(() => {
  const url = location.href;
  const tabs = Array.from(document.querySelectorAll('[role="tab"]')).map(t => ({ text: (t.innerText || '').trim(), selected: t.getAttribute('aria-selected') === 'true' }));
  const onLogin = /\\/login|onboarding|flow\\/login/.test(location.pathname + location.search) && document.querySelectorAll('article').length === 0;
  const bodyStart = document.body ? document.body.innerText.slice(0, 300) : '';
  const netError = location.protocol === 'chrome-error:' || /HTTP ERROR 403|ERR_|拒绝访问|Access denied/i.test(bodyStart) && document.querySelectorAll('article').length === 0 && tabs.length === 0;
  return { url, title: document.title, onLogin, netError, tabs, articles: document.querySelectorAll('article').length, hasMain: !!document.querySelector('main') };
})()`

function selectTabJs(tab) {
  const needles = tab === 'likes' ? ['喜欢', 'Likes'] : ['书签', 'Bookmarks']
  return `(() => {
    const needles = ${JSON.stringify(needles)};
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    const t = tabs.find(el => { const s = (el.innerText || '').trim(); return needles.some(n => s.includes(n)); });
    if (!t) return 'not-found';
    if (t.getAttribute('aria-selected') !== 'true') { t.click(); return 'clicked'; }
    return 'already';
  })()`
}

const EXPAND_JS = `(() => {
  let n = 0;
  document.querySelectorAll('article button').forEach(b => {
    const t = (b.innerText || '').trim();
    if (t === '显示更多' || t === 'Show more') { b.click(); n++; }
  });
  return n;
})()`

const EXTRACT_JS = `(() => {
  const KEY = 'webCrawlerCollector';
  window[KEY] = window[KEY] || {};
  const arts = Array.from(document.querySelectorAll('article'));
  for (const a of arts) {
    const timeLink = a.querySelector('a[id$="-time"]') || (a.querySelector('time') && a.querySelector('time').closest('a')) || a.querySelector('a[href*="/status/"]');
    if (!timeLink) continue;
    const href = timeLink.getAttribute('href') || '';
    const m = href.match(/\\/status\\/(\\d+)/);
    if (!m) continue;
    const id = m[1];
    const cleanHref = href.split('?')[0].replace(/\\/analytics$/, '');
    const url = cleanHref.startsWith('http') ? cleanHref : 'https://x.com' + cleanHref;
    const textEl = a.querySelector('span[id$="-text"]') || a.querySelector('[data-testid="tweetText"]');
    const text = textEl ? (textEl.innerText || '').trim() : '';
    let handle = '', displayName = '';
    for (const l of a.querySelectorAll('a[href^="/"]')) {
      const h = l.getAttribute('href') || '';
      if (/^\\/[A-Za-z0-9_]+$/.test(h)) {
        if (!handle) handle = h.slice(1);
        const lt = (l.innerText || '').trim();
        if (lt && !lt.startsWith('@') && !displayName) { displayName = lt; break; }
      }
    }
    const groups = Array.from(a.querySelectorAll('div[role="group"][aria-label]')).map(g => g.getAttribute('aria-label') || '');
    const metrics = groups.find(x => /次|回复|repl|like|repost/i.test(x)) || groups[0] || '';
    const seenImg = new Set();
    const candidates = [];
    for (const im of a.querySelectorAll('img[src*="pbs.twimg.com/media"], img[src*="pbs.twimg.com/card_img"]')) {
      const src = im.getAttribute('src') || '';
      const base = src.split('?')[0];
      if (!src || seenImg.has(base)) continue;
      seenImg.add(base);
      candidates.push({ src, alt: (im.getAttribute('alt') || '').slice(0, 120) });
    }
    for (const v of a.querySelectorAll('video[poster*="pbs.twimg.com/media"]')) {
      const src = v.getAttribute('poster') || '';
      const base = src.split('?')[0];
      if (src && !seenImg.has(base)) { seenImg.add(base); candidates.push({ src, alt: '视频封面' }); }
    }
    const imgs = candidates.map(c => c.src.split('?')[0]);
    const timeText = (timeLink.innerText || '').trim();
    const prev = window[KEY][id];
    window[KEY][id] = {
      id, url, handle,
      displayName: displayName || handle || (prev && prev.displayName) || '',
      timeText: timeText || (prev && prev.timeText) || '',
      text: text.length >= ((prev && prev.text) || '').length ? text : prev.text,
      metrics: metrics || (prev && prev.metrics) || '',
      images: imgs.length ? imgs : ((prev && prev.images) || []),
      imageCandidates: candidates.length ? candidates : ((prev && prev.imageCandidates) || []),
      order: prev ? prev.order : Object.keys(window[KEY]).length,
    };
  }
  const ordered = Object.values(window[KEY]).sort((a, b) => a.order - b.order);
  const lastArt = arts.length ? arts[arts.length - 1] : null;
  const lastArticleTop = lastArt ? lastArt.getBoundingClientRect().top + window.scrollY : 0;
  const pendingSuspense = document.documentElement.innerHTML.split('<!--$?-->').length - 1;
  return {
    ordered,
    count: ordered.length,
    scrollY: window.scrollY,
    innerHeight: window.innerHeight,
    docHeight: document.documentElement.scrollHeight,
    pendingSuspense,
    lastArticleTop,
    url: location.href,
  };
})()`

export function snowflakeToMs(id) {
  try { return Number((BigInt(String(id)) >> 22n) + 1288834974657n) } catch { return 0 }
}

export function formatLocalTime(id) {
  const ms = snowflakeToMs(id)
  if (!ms) return ''
  try {
    return new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 16)
  } catch {
    return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ')
  }
}

function csvEscape(val) {
  const s = String(val ?? '')
  return `"${s.replace(/"/g, '""')}"`
}

export function exportFiles(items, outputDir, tab = 'bookmarks') {
  fs.mkdirSync(outputDir, { recursive: true })
  const base = tab === 'likes' ? 'x-likes' : 'x-bookmarks'
  const jsonPath = path.join(outputDir, `${base}.json`)
  const mdPath = path.join(outputDir, `${base}.md`)
  const csvPath = path.join(outputDir, `${base}.csv`)
  const label = tab === 'likes' ? '喜欢' : '书签'

  fs.writeFileSync(jsonPath, JSON.stringify(items, null, 2), 'utf8')

  const md = [`# X（Twitter）${label}导出`, '', `- 导出时间：${new Date().toLocaleString('sv-SE').slice(0, 19)}`, `- 共 ${items.length} 条（按 X 列表顺序，最新在前）`, '']
  items.forEach((it, idx) => {
    md.push(`## ${idx + 1}. ${it.displayName || it.handle} (@${it.handle}) · ${it.datetime || it.timeText || ''}`, '')
    md.push(it.text && it.text.trim() ? it.text.trim() : '*（无正文，可能是纯媒体/卡片帖子，点链接查看）*', '')
    if (it.metrics) md.push(`- 数据：${it.metrics}`)
    if (it.imageFiles?.length) {
      it.imageFiles.forEach((f, i) => md.push(`![图片 ${i + 1}](${String(f).replace(/\\/g, '/')})`, ''))
    } else if (it.images?.length) {
      md.push(`- 图片：${it.images.join(' ')}`)
    }
    md.push(`- 链接：${it.url}`, '')
  })
  fs.writeFileSync(mdPath, md.join('\n'), 'utf8')

  const header = ['序号', '发布时间', '作者', '用户名', '正文', '链接', '互动数据', '图片', '图片文件']
  const lines = [header.map(csvEscape).join(',')]
  items.forEach((it, idx) => {
    lines.push([idx + 1, it.datetime || '', it.displayName || '', it.handle ? '@' + it.handle : '', it.text || '', it.url || '', it.metrics || '', (it.images || []).join(' '), (it.imageFiles || []).join('; ')].map(csvEscape).join(','))
  })
  // BOM so Excel opens UTF-8 Chinese correctly
  fs.writeFileSync(csvPath, String.fromCharCode(0xfeff) + lines.join('\r\n'), 'utf8')
  return { json: jsonPath, md: mdPath, csv: csvPath }
}

export class WebCrawler {
  constructor(config = {}) {
    this.dataDir = path.resolve(config.dataDir || 'web-crawler-data')
    this.outputDir = path.resolve(config.outputDir || path.join(this.dataDir, 'output'))
    fs.mkdirSync(this.dataDir, { recursive: true })
    this.settingsPath = path.join(this.dataDir, 'settings.json')
    this.storePath = path.join(this.dataDir, 'store.json')
    this.settings = { ...DEFAULTS, ...this._readSettingsFile(), ...(config.settings || {}) }
    // Patch-level booleans that live on top-level config
    if (typeof config.headless === 'boolean') this.settings.headless = config.headless
    if (config.browserPath) this.settings.browserPath = config.browserPath

    this.browser = new BrowserManager({
      dataDir: this.dataDir,
      debugPort: config.debugPort || 9377,
      browserPath: this.settings.browserPath || '',
      headless: this.settings.headless,
      background: this.settings.background,
    })
    this.imageDownloader = new ImageDownloader({
      imageDir: path.join(this.outputDir, 'images'),
      proxy: this.settings.proxy || detectSystemProxy(),
      concurrency: this.settings.imageConcurrency,
      maxBytes: this.settings.maxImageBytes,
    })
    this.running = null
    this.lastRun = this._readJson(path.join(this.dataDir, 'last-run.json'), null)
    this.remoteCounts = this._readJson(path.join(this.dataDir, 'remote-counts.json'), {})
    this._idleCloseTimer = null
  }

  setRemoteCount(siteKey, count) {
    if (!siteKey || !Number.isFinite(Number(count))) return
    this.remoteCounts = {
      ...this.remoteCounts,
      [siteKey]: { count: Number(count), at: new Date().toISOString() },
    }
    this._writeJson(path.join(this.dataDir, 'remote-counts.json'), this.remoteCounts)
  }

  cancelIdleClose() {
    if (this._idleCloseTimer) { clearTimeout(this._idleCloseTimer); this._idleCloseTimer = null }
  }

  /** Close the hidden background browser after inactivity so no Edge process lingers. */
  scheduleIdleClose() {
    this.cancelIdleClose()
    const ms = Number(this.settings.backgroundIdleCloseMs)
    if (!ms || ms <= 0 || !this.settings.background) return
    this._idleCloseTimer = setTimeout(() => {
      this._idleCloseTimer = null
      if (!this.running) this.closeBrowser().catch(() => {})
    }, ms)
    this._idleCloseTimer.unref?.()
  }

  _readSettingsFile() {
    const s = this._readJson(this.settingsPath, {})
    delete s.dataDir
    delete s.outputDir
    delete s.debugPort
    return s
  }

  _readJson(file, fallback) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
  }

  _writeJson(file, obj) {
    const tmp = file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8')
    fs.renameSync(tmp, file)
  }

  updateSettings(patch = {}) {
    const allowed = ['headless', 'background', 'backgroundIdleCloseMs', 'minimizeWindow', 'mode', 'limit', 'stopAfterKnown', 'maxStagnant', 'scrollDelayMs', 'maxRounds', 'browserPath', 'loginWaitMs', 'downloadImages', 'githubToken', 'maxImagesPerPost', 'imageConcurrency', 'maxImageBytes', 'proxy']
    const clean = {}
    for (const k of allowed) if (patch[k] !== undefined) clean[k] = patch[k]
    if (clean.mode && !['incremental', 'full'].includes(clean.mode)) delete clean.mode
    const fileSettings = { ...this._readSettingsFile(), ...clean }
    this._writeJson(this.settingsPath, fileSettings)
    this.settings = { ...this.settings, ...clean }
    if (clean.headless !== undefined) this.browser.headless = clean.headless
    if (clean.background !== undefined) this.browser.background = clean.background
    if (clean.browserPath !== undefined) this.browser.browserPath = clean.browserPath
    if (clean.proxy !== undefined || clean.imageConcurrency !== undefined || clean.maxImageBytes !== undefined) {
      this.imageDownloader = new ImageDownloader({
        imageDir: path.join(this.outputDir, 'images'),
        proxy: this.settings.proxy || detectSystemProxy(),
        concurrency: this.settings.imageConcurrency,
        maxBytes: this.settings.maxImageBytes,
      })
    }
    return this.settings
  }

  getStore() {
    return this._readJson(this.storePath, { version: 1, tabs: {} })
  }

  async _isLoggedIn() {
    const s = await this.browser.eval(PAGE_STATE_JS)
    if (!s) return false
    if (s.onLogin) return false
    return /https?:\/\/(x|twitter)\.com/.test(s.url)
  }

  async status() {
    const loggedInCookie = await this.hasAuthCookie()
    const running = await this.browser.isRunning()
    const store = this.getStore()
    let currentUrl = ''
    if (running) {
      try {
        await this.browser.connect()
        const pages = (await this.browser.cdp.send('Target.getTargets')).targetInfos.filter(t => t.type === 'page')
        const xPage = pages.find(p => (p.url || '').includes('x.com') || (p.url || '').includes('twitter.com'))
        if (xPage) {
          await this.browser.getPageSession('x.com').catch(() => null)
          if (this.browser.sessionId) {
            const s = await this.browser.eval(PAGE_STATE_JS)
            currentUrl = s.url
          }
        }
      } catch {}
    }
    const counts = {}
    for (const [k, v] of Object.entries(store.tabs || {})) counts[k] = Object.keys(v.items || {}).length
    const imageFiles = new Set()
    for (const v of Object.values(store.tabs || {})) {
      for (const it of Object.values(v.items || {})) {
        for (const f of (it.imageFiles || [])) imageFiles.add(f)
      }
    }
    return {
      browserRunning: running,
      loggedIn: loggedInCookie,
      currentUrl,
      headless: this.browser.headless,
      dataDir: this.dataDir,
      outputDir: this.outputDir,
      profileDir: this.browser.profileDir,
      counts,
      remoteCounts: this.remoteCounts,
      downloadedImages: imageFiles.size,
      proxy: this.imageDownloader.proxy,
      settings: this.settings,
      lastRun: this.lastRun,
      busy: Boolean(this.running),
    }
  }

  /** Authoritative login check: auth_token cookie (CDP when running, SQLite on disk otherwise). */
  async hasAuthCookie() {
    try {
      if (await this.browser.isRunning()) {
        await this.browser.connect()
        const r = await this.browser.cdp.send('Storage.getCookies')
        return (r.cookies || []).some(c => c.name === 'auth_token' && /(^|\.)x\.com$/.test(c.domain) && (!c.expires || c.expires > Date.now() / 1000))
      }
    } catch {}
    try {
      const { DatabaseSync } = await import('node:sqlite')
      for (const rel of ['Default/Network/Cookies', 'Default/Cookies']) {
        const file = path.join(this.browser.profileDir, rel)
        if (!fs.existsSync(file)) continue
        const db = new DatabaseSync(file, { readOnly: true })
        try {
          // Compare in SQLite 64-bit integer space; reading expires_utc into JS Number overflows.
          const now = (BigInt(Date.now()) + 11644473600000n) * 1000n
          const rows = db.prepare(`SELECT 1 FROM cookies WHERE name = 'auth_token' AND host_key LIKE '%x.com' AND (expires_utc = 0 OR expires_utc > ${now}) LIMIT 1`).all()
          if (rows.length) return true
        } finally { db.close() }
      }
    } catch {}
    return false
  }

  async login({ loginWaitMs = this.settings.loginWaitMs } = {}) {
    this.cancelIdleClose()
    this.browser.background = false
    await this.browser.launch({ headless: false, background: false, startUrl: 'https://x.com/i/bookmarks' })
    await this.browser.showWindow()
    await this.browser.connect()
    // Dedicated X tab: startup pages (extensions / sync confirmation) must not hide login.
    const { targetInfos } = await this.browser.cdp.send('Target.getTargets')
    let target = (targetInfos || []).find(t => t.type === 'page' && /x\.com|twitter\.com/.test(t.url || ''))
    if (!target) {
      target = await this.browser.cdp.send('Target.createTarget', { url: 'https://x.com/i/bookmarks' })
    }
    // Close startup clutter (extension welcome / sync confirmation) so the X login tab is unmistakable.
    for (const t of targetInfos || []) {
      if (t.type === 'page' && t.targetId !== target.targetId) {
        await this.browser.cdp.send('Target.closeTarget', { targetId: t.targetId }).catch(() => {})
      }
    }
    await this.browser.cdp.send('Target.activateTarget', { targetId: target.targetId }).catch(() => {})
    try {
      const { windowId } = await this.browser.cdp.send('Browser.getWindowForTarget', { targetId: target.targetId })
      await this.browser.cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } })
    } catch {}
    this.browser.targetId = target.targetId
    const { sessionId } = await this.browser.cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
    this.browser.sessionId = sessionId
    await this.browser.cdp.send('Page.enable', {}, sessionId).catch(() => {})
    await this.browser.cdp.send('Runtime.enable', {}, sessionId).catch(() => {})
    await this.browser.cdp.send('Page.bringToFront', {}, sessionId).catch(() => {})
    await this.browser.navigate('https://x.com/i/bookmarks')
    await sleep(2500)
    const deadline = Date.now() + loginWaitMs
    while (Date.now() < deadline) {
      try {
        const cookieRes = await this.browser.cdp.send('Storage.getCookies')
        const hasAuth = (cookieRes.cookies || []).some(c => c.name === 'auth_token' && /(^|\.)x\.com$/.test(c.domain))
        const s = await this.browser.eval(PAGE_STATE_JS)
        if (hasAuth && !s.onLogin && /https?:\/\/(x|twitter)\.com/.test(s.url) && !/\/(login|i\/flow)/.test(s.url)) {
          await sleep(1500)
          if (this.settings.background) await this.browser.hideWindow()
          this.scheduleIdleClose()
          return { ok: true, loggedIn: true, url: s.url, message: '登录成功，登录态已保存在插件独立浏览器目录中。' }
        }
      } catch {}
      await sleep(2500)
    }
    if (this.settings.background) await this.browser.hideWindow()
    this.scheduleIdleClose()
    return { ok: false, loggedIn: false, code: 'LOGIN_TIMEOUT', message: '等待登录超时。请在弹出的独立 Edge 窗口里登录 X（不是日常 Chrome），完成后点「登录 X」重试；超时后窗口会自动关闭。' }
  }

  async crawl(opts = {}) {
    if (this.running) throw new Error('已有抓取任务正在运行中，请稍后再试。')
    this.cancelIdleClose()
    const p = this._crawlInner(opts).finally(() => {
      this.running = null
      this.scheduleIdleClose()
    })
    this.running = p
    return p
  }

  async _crawlInner(opts) {
    const tab = opts.tab === 'likes' ? 'likes' : 'bookmarks'
    const mode = opts.mode || this.settings.mode || 'sync'
    const limit = Number(opts.limit ?? this.settings.limit ?? 0)
    const headless = opts.headless !== undefined ? opts.headless : this.settings.headless
    const background = opts.background !== undefined ? opts.background : this.settings.background
    const interactiveLogin = opts.interactiveLogin !== undefined ? opts.interactiveLogin : true
    const stopAfterKnown = Number(opts.stopAfterKnown || this.settings.stopAfterKnown || 25)
    const maxStagnant = Number(opts.maxStagnant || this.settings.maxStagnant || 12)
    const delayMs = Number(opts.scrollDelayMs || this.settings.scrollDelayMs || 1100)
    const maxRounds = Number(opts.maxRounds || this.settings.maxRounds || 200)
    const downloadImages = opts.downloadImages !== undefined ? !!opts.downloadImages : this.settings.downloadImages !== false
    const startAt = Date.now()
    const targetUrl = tab === 'likes' ? 'https://x.com/i/history' : 'https://x.com/i/bookmarks'

    // Always crawl in a fresh tab: reusing a restored X tab can leave SSR Suspense stuck.
    await this.browser.launch({ headless, background, startUrl: 'about:blank' })
    const workPage = await this.browser.createBackgroundPage('about:blank')
    this.browser.targetId = workPage.targetId
    this.browser.sessionId = workPage.sessionId
    await this.browser.navigate(targetUrl)
    await sleep(4000)

    let state = await this.browser.eval(PAGE_STATE_JS)
    // Wait for streaming SSR Suspense markers to flush (max ~25s).
    for (let i = 0; i < 12 && !state.onLogin && !state.netError; i++) {
      const html = await this.browser.eval(`({ pending: document.documentElement.innerHTML.split('<!--$?-->').length - 1, dh: document.documentElement.scrollHeight, ih: window.innerHeight, arts: document.querySelectorAll('article').length })`).catch(() => null)
      if (!html || (html.pending === 0 && html.arts > 0 && html.dh > html.ih)) break
      await sleep(2000)
    }
    state = await this.browser.eval(PAGE_STATE_JS)

    if (state.onLogin) {
      if (!interactiveLogin) {
        await workPage.close()
        return { ok: false, code: 'LOGIN_REQUIRED', message: 'X 登录态已失效或未登录。请调用 web_crawl 的 login 动作在弹出的窗口登录一次。' }
      }
      if (headless || background) {
        await workPage.close().catch(() => {})
        this.browser.background = false
        await this.browser.relaunch({ headless: false })
        await this.browser.showWindow()
        await this.browser.getPageSession('x.com')
        await this.browser.navigate(targetUrl)
      }
      await sleep(3000)
      const deadline = Date.now() + Number(this.settings.loginWaitMs || 240000)
      let ok = false
      while (Date.now() < deadline) {
        const s = await this.browser.eval(PAGE_STATE_JS).catch(() => null)
        if (s && !s.onLogin && !/\/login|onboarding/.test(s.url)) { ok = true; break }
        await sleep(3000)
      }
      if (!ok) return { ok: false, code: 'LOGIN_TIMEOUT', message: '等待登录超时，未完成 X 登录。' }
      await this.browser.navigate(targetUrl)
      await sleep(4000)
    }

    // Ensure correct tab (历史页内有 书签 / 喜欢 两个标签)
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await this.browser.eval(selectTabJs(tab)).catch(() => 'err')
      await sleep(r === 'clicked' ? 2000 : 800)
      const check = await this.browser.eval(PAGE_STATE_JS)
      const targetTab = check.tabs.find(t => (tab === 'likes' ? /喜欢|Likes/.test(t.text) : /书签|Bookmarks/.test(t.text)))
      if (!targetTab || targetTab.selected) break
    }

    // Reset page collector and scroll to top
    await this.browser.eval('window.webCrawlerCollector = {}; window.scrollTo(0, 0); true')
    await sleep(1500)

    // Keep the page active while off-screen (X virtualizes its timeline).
    if (!headless && !background && (opts.minimizeWindow ?? this.settings.minimizeWindow)) {
      // Only minimize AFTER the initial timeline has rendered in a normal window.
      await this.browser.minimizeWindow()
      await sleep(500)
    }

    const store = this.getStore()
    if (!store.tabs) store.tabs = {}
    const tabStore = store.tabs[tab] || { items: {}, feedOrder: [] }
    tabStore.items = tabStore.items || {}
    tabStore.feedOrder = tabStore.feedOrder || []
    const knownBefore = new Set(Object.keys(tabStore.items))
    const collected = new Map()

    let stagnant = 0
    let lastCount = 0
    let lastScrollY = -1
    let stoppedReason = 'max-rounds'
    let lastPendingSuspense = 0
    let lastDocHeight = 0

    for (let round = 0; round < maxRounds; round++) {
      await this.browser.eval(EXPAND_JS).catch(() => 0)
      await sleep(delayMs)
      const snap = await this.browser.eval(EXTRACT_JS)
      lastPendingSuspense = snap.pendingSuspense || 0
      lastDocHeight = snap.docHeight || 0
      for (const item of snap.ordered) {
        const prev = collected.get(item.id)
        collected.set(item.id, {
          ...item,
          text: item.text && item.text.length >= ((prev && prev.text) || '').length ? item.text : (prev ? prev.text : item.text || ''),
          images: item.images?.length ? item.images : (prev?.images || []),
          imageCandidates: item.imageCandidates?.length ? item.imageCandidates : (prev?.imageCandidates || []),
        })
      }

      const orderedIds = snap.ordered.map(x => x.id)
      let knownTail = 0
      for (let i = orderedIds.length - 1; i >= 0; i--) {
        if (knownBefore.has(orderedIds[i])) knownTail++
        else break
      }

      if (limit > 0 && collected.size >= limit) { stoppedReason = `limit(${limit})`; break }
      if (mode === 'incremental' && knownTail >= stopAfterKnown && round >= 2) { stoppedReason = 'incremental-known-tail'; break }

      const grew = collected.size > lastCount
      const moved = Math.abs(snap.scrollY - lastScrollY) > 50
      if (!grew && !moved) stagnant++
      else stagnant = 0
      lastCount = collected.size
      lastScrollY = snap.scrollY

      const realBottomReached = lastPendingSuspense === 0 && (snap.docHeight > snap.innerHeight + 200 || collected.size === 0)
      const atBottom = realBottomReached && snap.scrollY + snap.innerHeight >= snap.docHeight - 120
      const stagnantLimit = realBottomReached ? maxStagnant : maxStagnant + 8
      if (stagnant >= stagnantLimit) { stoppedReason = atBottom ? 'reached-bottom' : 'stagnant'; break }

      // Keep lifecycle active if virtual scroll stalls
      if (stagnant >= 3) {
        await this.browser.cdp.send('Page.setWebLifecycleState', { state: 'active' }, this.browser.sessionId).catch(() => {})
      }
      // Scroll in viewport-sized steps so X's virtualized timeline mounts every post.
      if (stagnant >= 4) {
        await this.browser.eval(`window.scrollTo(0, ${snap.docHeight}); true`)
      } else {
        const step = Math.max(500, Math.min(1200, Math.round(snap.innerHeight * 0.75)))
        const nextY = Math.max(snap.scrollY + step, snap.lastArticleTop - 200)
        await this.browser.eval(`window.scrollTo(0, ${Math.round(nextY)}); true`)
      }
    }

    // Apply limit to feed order
    const sessionIds = Array.from(collected.values()).sort((a, b) => a.order - b.order).map(x => x.id)
    const finalIds = limit > 0 ? sessionIds.slice(0, limit) : sessionIds

    if (finalIds.length === 0) {
      const lastState = await this.browser.eval(PAGE_STATE_JS).catch(() => null)
      // Confirmed empty timeline only when X explicitly renders its empty-state message
      const bodyTail = await this.browser.eval(`document.querySelector('main') ? document.querySelector('main').innerText.slice(-400) : ''`).catch(() => '')
      const confirmedEmpty = /暂无帖子|没有.*帖子|Nothing to see here|No posts/i.test(bodyTail || '') && !(lastState?.onLogin || lastState?.netError)
      if (!confirmedEmpty) {
        await workPage.close()
        return {
          ok: false,
          code: lastState?.netError ? 'PAGE_BLOCKED' : 'NO_POSTS_FOUND',
          message: lastState?.netError ? 'X 页面返回了拒绝访问/网络错误（可能被风控或网络波动），未更新导出文件，请稍后重试或用有头模式再试。' : '本次没有读取到任何帖子，已保留原有库和导出文件不变。可尝试 mode=full 或先用 login 检查登录态。',
          pageUrl: lastState?.url || '',
          pageTitle: lastState?.title || '',
          durationSeconds: Math.round((Date.now() - startAt) / 1000),
        }
      }
    }

    const nowIso = new Date().toISOString()
    let added = 0
    let updated = 0
    const itemsMap = {}
    for (const id of finalIds) {
      const raw = collected.get(id)
      if (!raw) continue
      const prev = tabStore.items[id]
      const datetime = formatLocalTime(id)
      const normalized = {
        id: String(id),
        url: raw.url,
        handle: raw.handle || '',
        displayName: raw.displayName || raw.handle || '',
        datetime,
        createdAtMs: snowflakeToMs(id),
        timeText: raw.timeText || '',
        text: raw.text || '',
        metrics: raw.metrics || '',
        images: raw.images || [],
        imageCandidates: raw.imageCandidates || [],
        imageFiles: prev?.imageFiles || [],
        imageDetails: prev?.imageDetails || [],
        firstSeenAt: prev?.firstSeenAt || nowIso,
        lastSeenAt: nowIso,
      }
      if (!prev) added++
      else if ((prev.text || '') !== normalized.text || (prev.metrics || '') !== normalized.metrics) updated++
      tabStore.items[id] = normalized
      itemsMap[id] = normalized
    }
    // Merge feed order: current feed snapshot first, then any older stored items not re-visited
    const seenSet = new Set(Object.keys(tabStore.items))
    const mergedOrder = []
    for (const id of finalIds) if (seenSet.has(id) && !mergedOrder.includes(id)) mergedOrder.push(id)
    // Sync mode aligns local library with remote bookmarks once the full feed was visited.
    // Guardrails: never prune on an early stop, leftover streaming Suspense, or a suspicious mass drop.
    const prevCount = Object.keys(tabStore.items).length
    const reachedFullBottom = (mode === 'sync' || mode === 'full') && stoppedReason === 'reached-bottom' && lastPendingSuspense === 0
    const candidateRemoved = Object.keys(tabStore.items).filter(id => !new Set(finalIds).has(id)).length
    const massDropRisk = !opts.force && finalIds.length === 0 && prevCount > 0 ||
      !opts.force && prevCount >= 20 && candidateRemoved > Math.max(25, prevCount * 0.5)
    const reconcile = reachedFullBottom && !massDropRisk
    let removed = 0
    let skippedPrune = 0
    if (reconcile) {
      const remoteSet = new Set(finalIds)
      for (const id of Object.keys(tabStore.items)) {
        if (!remoteSet.has(id)) { delete tabStore.items[id]; removed++ }
      }
      tabStore.feedOrder = mergedOrder
    } else {
      skippedPrune = massDropRisk && reachedFullBottom ? candidateRemoved : 0
      for (const id of tabStore.feedOrder) if (seenSet.has(id) && !mergedOrder.includes(id)) mergedOrder.push(id)
      tabStore.feedOrder = mergedOrder
    }
    store.tabs[tab] = tabStore
    this._writeJson(this.storePath, store)
    await workPage.close().catch(() => {})

    let downloadedImages = 0
    let failedImages = 0
    if (downloadImages) {
      const maxPerPost = Number(this.settings.maxImagesPerPost) || 12
      const dedup = new Map()
      for (const id of tabStore.feedOrder) {
        const item = tabStore.items[id]
        if (!item) continue
        const srcs = (item.imageCandidates?.length ? item.imageCandidates.map(c => c.src) : (item.images || [])).slice(0, maxPerPost)
        if (!srcs.length) continue
        const existing = item.imageFiles || []
        if (existing.length >= srcs.length) continue
        srcs.forEach((url, idx) => {
          if (!/^https?:\/\//.test(url) || dedup.has(url)) return
          dedup.set(url, { id, idx })
        })
      }
      if (dedup.size) {
        const tasks = Array.from(dedup.keys()).map(url => ({ url, baseName: `x_${tab}_${dedup.get(url).id}` }))
        const results = await this.imageDownloader.downloadMany(tasks)
        const perItem = new Map()
        Array.from(dedup.keys()).forEach((url, i) => {
          const r = results[i]
          if (!r) { failedImages++; return }
          downloadedImages++
          const { id, idx } = dedup.get(url)
          if (!perItem.has(id)) perItem.set(id, [])
          perItem.get(id).push({ idx, localPath: r.localPath, originalUrl: r.originalUrl, bytes: r.bytes })
        })
        for (const [id, arr] of perItem) {
          const item = tabStore.items[id]
          if (!item) continue
          arr.sort((a, b) => a.idx - b.idx)
          item.imageFiles = arr.map(x => x.localPath)
          item.imageDetails = arr.map(x => ({ localPath: x.localPath, originalUrl: x.originalUrl, bytes: x.bytes }))
        }
        this._writeJson(this.storePath, store)
      }
    }

    // Export full store for this tab (in feed order)
    const allExportItems = tabStore.feedOrder.map(id => tabStore.items[id]).filter(Boolean)
    const files = exportFiles(allExportItems, opts.outputDir || this.outputDir, tab)

    this.lastRun = {
      at: nowIso,
      tab,
      mode,
      durationMs: Date.now() - startAt,
      added,
      updated,
      removed,
      reconciled: reconcile,
      skippedPrune,
      remoteCount: reachedFullBottom ? finalIds.length : null,
      visitedInRun: finalIds.length,
      totalInStore: allExportItems.length,
      stoppedReason,
    }
    this._writeJson(path.join(this.dataDir, 'last-run.json'), this.lastRun)
    if (reachedFullBottom) this.setRemoteCount(tab, finalIds.length)

    // Append compact audit log
    try {
      const logLine = JSON.stringify({ ...this.lastRun, newUrls: finalIds.filter(id => !knownBefore.has(id)).map(id => tabStore.items[id]?.url).slice(0, 500) }) + '\n'
      fs.appendFileSync(path.join(this.dataDir, 'crawl-history.jsonl'), logLine, 'utf8')
    } catch {}

    return {
      ok: true,
      tab,
      mode,
      durationSeconds: Math.round((Date.now() - startAt) / 1000),
      added,
      updated,
      removed,
      reconciled: reconcile,
      skippedPrune,
      remoteCount: reachedFullBottom ? finalIds.length : null,
      visitedInRun: finalIds.length,
      totalInStore: allExportItems.length,
      downloadedImages,
      failedImages,
      newestDatetime: allExportItems[0]?.datetime || '',
      oldestDatetime: allExportItems[allExportItems.length - 1]?.datetime || '',
      stoppedReason,
      files,
      sample: allExportItems.slice(0, 5).map(it => ({ datetime: it.datetime, author: it.displayName, handle: it.handle, text: it.text.slice(0, 80), url: it.url })),
    }
  }

  async closeBrowser() {
    this.cancelIdleClose()
    await this.browser.close()
    return { ok: true }
  }
}
