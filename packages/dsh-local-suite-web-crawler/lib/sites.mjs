// Site-specific collectors for Zhihu and Heybox favourites.
// Uses the same isolated Edge profile as X, captures the site's own API responses
// (so request signing / cookies are handled by the real page), and normalizes
// them into the same item schema used by data/store.json.
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const CAPTURE_HOOK = `(() => {
  if (window.__wcCapture) return;
  window.__wcCapture = [];
  const push = (url, body) => {
    try {
      if (!url || !body || body.length > 3000000) return;
      window.__wcCapture.push({ url, body });
      if (window.__wcCapture.length > 80) window.__wcCapture.shift();
    } catch {}
  };
  const f = window.fetch;
  if (f) window.fetch = async function() {
    const resp = await f.apply(this, arguments);
    try {
      const arg = arguments[0];
      const url = typeof arg === 'string' ? arg : (arg && arg.url) || '';
      if (url) resp.clone().text().then(t => push(url, t)).catch(() => {});
    } catch {}
    return resp;
  };
  const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(m, u) { this.__wcUrl = u; return open.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function() {
    this.addEventListener('load', () => { try { push(this.__wcUrl, this.responseText); } catch {} });
    return send.apply(this, arguments);
  };
})();`

export const SITES = {
  zhihu: {
    key: 'zhihu',
    label: '知乎',
    loginUrl: 'https://www.zhihu.com/signin',
    favUrl: 'https://www.zhihu.com/people/me/collections',
    homeUrl: 'https://www.zhihu.com/',
    capturePattern: /api\/v4\/(me\/collections|collections\/[^/?]+\/items|people\/[^/?]+\/collections)/i,
    loginPattern: /\/signin|\/login|oauth/i,
    authCookie: (name, domain) => name === 'z_c0' && /zhihu\.com$/.test(domain || ''),
    normalize: normalizeZhihu,
  },
  heybox: {
    key: 'heybox',
    label: '小黑盒',
    loginUrl: 'https://www.xiaoheihe.cn/app/bbs/home',
    favUrl: 'https://www.xiaoheihe.cn/app/user/favour/content',
    homeUrl: 'https://www.xiaoheihe.cn/app/bbs/home',
    capturePattern: /fav\/folder|profile\/fav|link\/detail/i,
    loginPattern: /\/login|\/signin/i,
    authCookie: (name, domain) => /xiaoheihe\.cn$/.test(domain || '') && /^(heybox_id|user_heybox_id|pkey|user_pkey)$/i.test(name),
    authValid: (cookies) => {
      const on = (c) => /xiaoheihe\.cn$/.test(c.domain || '') && (!c.expires || c.expires < 0 || c.expires > Date.now() / 1000)
      const names = new Set((cookies || []).filter(on).map((c) => c.name))
      return (names.has('heybox_id') || names.has('user_heybox_id')) && (names.has('pkey') || names.has('user_pkey'))
    },
    normalize: normalizeHeybox,
  },
  github: {
    key: 'github',
    label: 'GitHub',
    loginUrl: 'https://github.com/login',
    favUrl: 'https://github.com/stars',
    homeUrl: 'https://github.com/',
    capturePattern: /user\/starred/,
    loginPattern: /\/login|\/signin/i,
    authCookie: (name, domain) => /github\.com$/.test(domain || '') && name === 'user_session',
    normalize: normalizeGitHub,
  },
}

export function siteAuthFromCookies(siteKey, cookies) {
  const site = SITES[siteKey]
  if (!site) return false
  if (site.authValid) return site.authValid(cookies || [])
  return (cookies || []).some((c) => {
    if (c.expires && c.expires > 0 && c.expires < Date.now() / 1000) return false
    return site.authCookie(c.name, c.domain)
  })
}

export async function siteHasAuthCookie(crawler, siteKey) {
  const site = SITES[siteKey]
  if (!site) return false
  try {
    if (await crawler.browser.isRunning()) {
      await crawler.browser.connect()
      const r = await crawler.browser.cdp.send('Storage.getCookies')
      if (siteAuthFromCookies(siteKey, r.cookies || [])) return true
    }
  } catch {}
  try {
    const { DatabaseSync } = await import('node:sqlite')
    const file = path.join(crawler.browser.profileDir, 'Default', 'Network', 'Cookies')
    if (!fs.existsSync(file)) return false
    const db = new DatabaseSync(file, { readOnly: true })
    try {
      const now = (BigInt(Date.now()) + 11644473600000n) * 1000n
      const rows = db.prepare(`SELECT host_key, name FROM cookies WHERE (expires_utc = 0 OR expires_utc > ${now})`).all()
      const cookies = rows.map((r) => ({ domain: r.host_key, name: r.name }))
      return site.authValid ? site.authValid(cookies) : siteAuthFromCookies(siteKey, cookies)
    } finally { db.close() }
  } catch {}
  return false
}

/** Open the site login page in the isolated browser and wait for its auth cookie. */
export async function siteLogin(crawler, siteKey, { waitMs = 120000 } = {}) {
  const site = SITES[siteKey]
  if (!site) throw new Error('未知站点: ' + siteKey)
  if (await siteHasAuthCookie(crawler, siteKey)) {
    return { ok: true, loggedIn: true, message: `${site.label} 已登录，登录态已保存在插件独立浏览器目录中。` }
  }
  crawler.cancelIdleClose?.()
  crawler.browser.background = false
  await crawler.browser.launch({ headless: false, background: false, startUrl: site.loginUrl })
  await crawler.browser.showWindow()
  await crawler.browser.connect()
  const { targetInfos } = await crawler.browser.cdp.send('Target.getTargets')
  let target = (targetInfos || []).find((t) => t.type === 'page' && siteKeyMatch(t.url, siteKey))
  if (!target) {
    target = await crawler.browser.cdp.send('Target.createTarget', { url: site.loginUrl })
  }
  for (const t of (targetInfos || [])) {
    if (t.type === 'page' && t.targetId !== target.targetId) {
      await crawler.browser.cdp.send('Target.closeTarget', { targetId: t.targetId }).catch(() => {})
    }
  }
  await crawler.browser.cdp.send('Target.activateTarget', { targetId: target.targetId }).catch(() => {})
  try {
    const { windowId } = await crawler.browser.cdp.send('Browser.getWindowForTarget', { targetId: target.targetId })
    await crawler.browser.cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } })
  } catch {}
  crawler.browser.targetId = target.targetId
  const { sessionId } = await crawler.browser.cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
  crawler.browser.sessionId = sessionId
  await crawler.browser.cdp.send('Page.enable', {}, sessionId).catch(() => {})
  await crawler.browser.cdp.send('Runtime.enable', {}, sessionId).catch(() => {})
  await crawler.browser.cdp.send('Page.bringToFront', {}, sessionId).catch(() => {})
  await crawler.browser.navigate(site.loginUrl)
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    if (await siteHasAuthCookie(crawler, siteKey)) {
      if (crawler.settings.background) await crawler.browser.hideWindow()
      crawler.scheduleIdleClose?.()
      return { ok: true, loggedIn: true, message: `${site.label} 登录成功，登录态已保存在插件独立浏览器目录中。` }
    }
    await sleep(2000)
  }
  if (crawler.settings.background) await crawler.browser.hideWindow()
  crawler.scheduleIdleClose?.()
  return { ok: false, loggedIn: false, code: 'LOGIN_TIMEOUT', message: `等待 ${site.label} 登录超时，请在弹出的独立 Edge 窗口里完成后重试。` }
}

function siteKeyMatch(url, siteKey) {
  const u = String(url || '').toLowerCase()
  if (siteKey === 'zhihu') return u.includes('zhihu.com')
  if (siteKey === 'github') return u.includes('github.com')
  return u.includes('xiaoheihe.cn')
}

/** Collect favourites from a site using its own authenticated page session. */
export async function collectSite(crawler, siteKey, opts = {}) {
  const site = SITES[siteKey]
  if (!site) throw new Error('未知站点: ' + siteKey)
  if (siteKey !== 'github' && !(await siteHasAuthCookie(crawler, siteKey))) {
    return { ok: false, code: 'LOGIN_REQUIRED', message: `请先在面板中登录 ${site.label}（在弹出的独立 Edge 窗口里登录）。` }
  }
  if (siteKey === 'zhihu') return await collectZhihu(crawler, opts)
  if (siteKey === 'github') return await collectGitHub(crawler, opts)
  const background = opts.background !== undefined ? opts.background : crawler.settings.background
  const headless = opts.headless !== undefined ? opts.headless : crawler.settings.headless
  crawler.cancelIdleClose?.()
  await crawler.browser.launch({ headless, background, startUrl: site.favUrl })
  const page = await crawler.browser.createBackgroundPage(site.favUrl, CAPTURE_HOOK)
  const evalJs = page.evalJs
  await sleep(4500)

  let state = await evalJs('({ url: location.href, title: document.title, captured: (window.__wcCapture||[]).length })')
  if (site.loginPattern.test(state?.url || '')) {
    await page.close()
    return { ok: false, code: 'LOGIN_REQUIRED', message: `${site.label} 登录态已过期，请重新登录。` }
  }

  // Resolve Zhihu "me" collections URL now that we're logged in.
  if (siteKey === 'zhihu' && /\/people\/me\//.test(state.url || '')) {
    const me = await evalJs('(async () => { try { const r = await fetch("https://www.zhihu.com/api/v4/me", { credentials: "include" }); const j = await r.json(); return j.url_token || ""; } catch { return ""; } })()')
    if (me) {
      await page.navigate(`https://www.zhihu.com/people/${encodeURIComponent(me)}/collections`)
      await sleep(4000)
      state = await evalJs('({ url: location.href, title: document.title, captured: (window.__wcCapture||[]).length })')
    }
  }

  // Scroll every scrollable container until the site reports no more pages.
  const rounds = Number(opts.rounds || 20)
  let reachedEnd = false
  let stagnant = 0
  let lastCaptured = -1
  for (let i = 0; i < rounds; i++) {
    const snap = await evalJs(`(() => {
      const scrollables = [document.scrollingElement || document.documentElement, ...Array.from(document.querySelectorAll('div,main,section'))]
        .filter(el => el && el.scrollHeight > el.clientHeight + 60);
      for (const el of scrollables) el.scrollTop = el.scrollHeight;
      const cap = window.__wcCapture || [];
      let hasMore = null;
      for (let k = cap.length - 1; k >= 0; k--) {
        if (/profile\\/fav\\/folder\\/v2\\/links/i.test(cap[k].url || '')) {
          try { hasMore = JSON.parse(cap[k].body)?.result?.has_next; } catch {}
          break;
        }
      }
      return { count: cap.length, hasNext: hasMore, scrolled: scrollables.length };
    })()`)
    await sleep(Number(opts.scrollDelayMs || 1000))
    if (snap?.hasNext === '0' || snap?.hasNext === 0 || snap?.hasNext === false) { reachedEnd = true; break }
    if (snap?.count === lastCaptured) stagnant++
    else stagnant = 0
    lastCaptured = snap?.count ?? -1
    if (stagnant >= 4) break
  }

  const captured = (await evalJs('JSON.stringify(window.__wcCapture || [])')) || '[]'
  await page.close()
  let raw = []
  try { raw = JSON.parse(captured) } catch {}
  const items = []
  const remoteIds = new Set()
  for (const entry of raw) {
    if (!site.capturePattern.test(entry.url || '')) continue
    let json
    try { json = JSON.parse(entry.body) } catch { continue }
    for (const it of site.normalize(json, siteKey)) {
      if (it?.id && !remoteIds.has(it.id)) { remoteIds.add(it.id); items.push(it) }
    }
  }

  // DOM fallback when capture returned nothing (e.g. client-side rendering without XHR).
  if (!items.length) {
    const domItems = await evalJs(site.domExtractJs)
    if (Array.isArray(domItems)) {
      for (const it of domItems) {
        if (it && it.id && !items.some((x) => x.id === it.id)) items.push(it)
      }
    }
  }

  if (!items.length) {
    if (raw.some(e => site.capturePattern.test(e.url || '') && /"status"\s*:\s*"login"/.test(e.body || ''))) {
      return { ok: false, code: 'LOGIN_REQUIRED', message: `${site.label} 登录态已过期，请点「登录${site.label}」重新登录。` }
    }
    return { ok: false, code: 'NO_POSTS_FOUND', message: `${site.label} 收藏页未解析到内容；页面：${state?.url || ''}。请确认已登录且收藏夹非空。` }
  }

  return await saveSiteItems(crawler, siteKey, items, state?.url || site.favUrl, {
    reconcile: reachedEnd || stagnant >= 4,
    remoteCount: items.length,
    source: 'page',
  })
}

/** Zhihu v4 API: personal collections -> items in each folder (paginated). */
async function collectZhihu(crawler, opts = {}) {
  const site = SITES.zhihu
  const background = opts.background !== undefined ? opts.background : crawler.settings.background
  const headless = opts.headless !== undefined ? opts.headless : crawler.settings.headless
  crawler.cancelIdleClose?.()
  await crawler.browser.launch({ headless, background, startUrl: site.homeUrl })
  const page = await crawler.browser.createBackgroundPage(site.homeUrl)
  const fetchApi = async (url) => {
    const text = await page.evalJs(`(async () => { try { const r = await fetch(${JSON.stringify(url)}, { credentials: 'include', headers: { 'x-requested-with': 'fetch' } }); if (!r.ok) return null; return await r.text(); } catch { return null; } })()`)
    if (!text) return null
    try { return JSON.parse(text) } catch { return null }
  }
  const me = await fetchApi('/api/v4/me')
  const token = me?.url_token
  if (!token) { await page.close(); return { ok: false, code: 'LOGIN_REQUIRED', message: '知乎登录态已失效，请重新登录。' } }
  const folders = []
  for (let offset = 0; offset < 200; offset += 20) {
    const j = await fetchApi(`/api/v4/people/${encodeURIComponent(token)}/collections?limit=20&offset=${offset}`)
    if (!j?.data?.length) break
    for (const f of j.data) if (f?.id) folders.push(f)
    if (j.paging?.is_end) break
  }
  if (!folders.length) { await page.close(); return { ok: false, code: 'NO_POSTS_FOUND', message: '知乎账号下没有收藏夹。' } }
  const items = []
  let truncated = false
  for (const folder of folders) {
    const maxPages = Number(opts.maxPages || 20)
    for (let p = 0; p < maxPages; p++) {
      const j = await fetchApi(`/api/v4/collections/${folder.id}/items?limit=20&offset=${p * 20}`)
      if (!j?.data?.length) break
      for (const row of j.data) {
        const it = normalizeZhihuItem(row.content || row, folder)
        if (it && it.id && !items.some((x) => x.id === it.id)) items.push(it)
      }
      if (j.paging?.is_end) break
      if (p === maxPages - 1) truncated = true
    }
  }
  await page.close()
  if (!items.length) return { ok: false, code: 'NO_POSTS_FOUND', message: '知乎收藏夹里没有解析到内容。' }
  return await saveSiteItems(crawler, 'zhihu', items, `https://www.zhihu.com/people/${token}/collections`, {
    reconcile: !truncated,
    remoteCount: items.length,
    source: 'api',
  })
}

function normalizeZhihuItem(c, folder) {
  const url = c.url || (c.question?.id ? `https://www.zhihu.com/question/${c.question.id}/answer/${c.id}` : '')
  const title = cleanText(c.title || c.excerpt_title || '')
  const html = String(c.content || '')
  const body = cleanText(html.replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n'))
  const text = [title, body].filter(Boolean).join('\n\n').slice(0, 6000)
  if (!text) return null
  const candidates = []
  if (c.image_url) candidates.push(c.image_url)
  if (c.thumbnail) candidates.push(c.thumbnail)
  for (const m of html.matchAll(/<img[^>]+(?:data-original|data-actualsrc|src)="([^"]+)"/gi)) candidates.push(m[1].replace(/&amp;/g, '&'))
  for (const u of [...candidates]) {
    if (/_r\.(jpg|jpeg|png|webp)/i.test(u)) candidates.push(u.replace(/_r\.(jpg|jpeg|png|webp)/i, '_orig.$1'))
  }
  const author = c.author || {}
  const votes = Number(c.voteup_count || 0)
  const comments = Number(c.comment_count || 0)
  return {
    id: 'zhihu_' + idFromUrl(c.id || url || title),
    url, handle: author.url_token || '', displayName: author.name || '知乎用户',
    datetime: fmtDate(c.created_time || c.created || c.updated_time || c.updated),
    text,
    metrics: [votes ? votes + ' 赞同' : '', comments ? comments + ' 评论' : '', folder?.title ? '收藏夹：' + folder.title : ''].filter(Boolean).join(' · '),
    images: [], imageCandidates: [...new Set(candidates.filter(Boolean))], imageFiles: [], imageDetails: [],
  }
}

/** Resolve a GitHub token: plugin setting -> env -> local `gh auth token`. Never sent to the client. */
export function githubApiToken(crawler) {
  const configured = String(crawler?.settings?.githubToken || '').trim()
  if (configured) return configured
  if (process.env.GITHUB_TOKEN || process.env.GH_TOKEN) return (process.env.GITHUB_TOKEN || process.env.GH_TOKEN).trim()
  try {
    const token = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    if (token) return token
  } catch {}
  return ''
}

async function githubApiFetch(pathAndQuery, token) {
  const res = await fetch(`https://api.github.com${pathAndQuery}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github.star+json',
      'X-GitHub-Api-Version': '2026-03-10',
      'User-Agent': 'dsh-web-crawler',
    },
  })
  return res
}

/** GitHub starred repositories via official REST API (no browser, includes starred_at). */
async function collectGitHubApi(crawler, token) {
  const items = []
  for (let page = 1; page <= 50; page++) {
    const res = await githubApiFetch(`/user/starred?per_page=100&page=${page}&sort=created&direction=desc`, token)
    if (res.status === 401 || res.status === 403) return null
    if (!res.ok) throw new Error(`GitHub API HTTP ${res.status}`)
    const rows = await res.json()
    if (!Array.isArray(rows) || !rows.length) break
    for (const row of rows) {
      const repo = row?.repo || row
      const it = normalizeGitHub({ ...repo, starred_at: row?.starred_at || repo?.starred_at })
      if (it?.id) items.push(it)
    }
    if (rows.length < 100) break
  }
  return await saveSiteItems(crawler, 'github', items, 'https://github.com/stars', {
    reconcile: true,
    remoteCount: items.length,
    source: 'api',
  })
}

/** Fallback: same-origin /stars HTML pages (cookies, no token required). */
async function collectGitHubHtml(crawler, opts = {}) {
  const background = opts.background !== undefined ? opts.background : crawler.settings.background
  const headless = opts.headless !== undefined ? opts.headless : crawler.settings.headless
  crawler.cancelIdleClose?.()
  await crawler.browser.launch({ headless, background, startUrl: 'https://github.com/stars' })
  const page = await crawler.browser.createBackgroundPage('https://github.com/stars')
  const { evalJs } = page
  const extractJs = `(() => {
    const doc = new DOMParser().parseFromString(window.__wcHtml, 'text/html');
    return Array.from(doc.querySelectorAll('li')).filter(li => li.querySelector('h3 > a[href]')).map(li => {
      const a = li.querySelector('h3 > a[href]');
      const full = a.getAttribute('href').replace(/^\\//, '');
      const desc = li.querySelector('p.col-9')?.textContent.trim() || '';
      const lang = li.querySelector('[itemprop="programmingLanguage"]')?.textContent.trim() || '';
      const stars = li.querySelector('a[href$="/stargazers"]')?.textContent.trim() || '';
      const forks = li.querySelector('a[href$="/forks"]')?.textContent.trim() || '';
      const starredAt = li.querySelector('relative-time[datetime]')?.getAttribute('datetime') || '';
      return { full_name: full, description: desc, language: lang, stargazers_count: stars, forks_count: forks, starred_at: starredAt, html_url: 'https://github.com/' + full };
    });
  })()`
  const userRes = await evalJs(`(async () => {
    try {
      const r = await fetch('/stars', { credentials: 'include' });
      if (r.status === 401 || r.status === 403) return { status: r.status };
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const link = doc.querySelector('a[href^="/stars/"]');
      return { status: r.status, user: link?.getAttribute('href')?.split('/')[2] || '' };
    } catch (e) { return { status: 0, error: String(e) }; }
  })()`)
  if (userRes?.status === 401 || userRes?.status === 403) {
    await page.close()
    return { ok: false, code: 'LOGIN_REQUIRED', message: 'GitHub 登录态已失效，请点「登录 GitHub」重新登录。' }
  }
  const user = userRes?.user
  if (!user) {
    await page.close()
    return { ok: false, code: 'LOGIN_REQUIRED', message: '未能识别 GitHub 登录用户，请点「登录 GitHub」重新登录。' }
  }
  const repos = []
  const maxPages = Number(opts.maxPages || 20)
  let reachedEnd = false
  for (let p = 1; p <= maxPages; p++) {
    const r = await evalJs(`(async () => { try {
      const r = await fetch('/stars/${user}/repositories?filter=all&page=${p}', { credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      if (!r.ok) return { status: r.status, items: [] };
      window.__wcHtml = await r.text();
      return { status: r.status, items: ${extractJs} };
    } catch (e) { return { status: 0, items: [], error: String(e) }; } })()`)
    if (r?.status === 401 || r?.status === 403) {
      await page.close()
      return { ok: false, code: 'LOGIN_REQUIRED', message: 'GitHub 登录态已失效，请点「登录 GitHub」重新登录。' }
    }
    if (!r || r.status !== 200) break
    const batch = Array.isArray(r.items) ? r.items : []
    if (batch.length < 30) reachedEnd = true
    if (!batch.length) break
    const before = repos.length
    for (const repo of batch) {
      if (repo?.full_name && !repos.some(x => x.full_name === repo.full_name)) repos.push(repo)
    }
    if (repos.length === before) break
  }
  await page.close()
  const items = repos.map(normalizeGitHub).filter(x => x && x.id)
  if (!items.length) return { ok: false, code: 'NO_POSTS_FOUND', message: 'GitHub 账号下没有加星的项目。' }
  return await saveSiteItems(crawler, 'github', items, 'https://github.com/stars', {
    reconcile: reachedEnd,
    remoteCount: items.length,
    source: 'page',
  })
}

async function collectGitHub(crawler, opts = {}) {
  const token = githubApiToken(crawler)
  if (token) {
    try {
      const res = await collectGitHubApi(crawler, token)
      if (res) return res
    } catch (err) {
      // Network / API failure falls back to the browser HTML collector below.
      console.warn?.('[dsh-web-crawler] GitHub API 抓取失败，回退网页模式：', err?.message || err)
    }
  }
  return await collectGitHubHtml(crawler, opts)
}

/** Remove a star from a repository (both remote and local store). */
export async function unstarGitHub(crawler, { id, fullName } = {}) {
  const store = crawler.getStore()
  const tab = store.tabs?.github
  const item = (id && tab?.items?.[id]) || (fullName && tab?.items?.['github_' + fullName])
  if (!item) return { ok: false, code: 'NOT_FOUND', message: '未找到该点星项目。' }
  const name = item.fullName || String(item.id || '').replace(/^github_/, '')
  const token = githubApiToken(crawler)
  let status = 0
  if (token) {
    const res = await githubApiFetch(`/user/starred/${encodeURIComponent(name)}`, token)
    status = res.status
    if (status === 401 || status === 403) {
      return { ok: false, code: 'LOGIN_REQUIRED', message: 'GitHub Token 无效或权限不足，请更新 Token 后重试。' }
    }
    if (status !== 204 && status !== 404) {
      return { ok: false, code: 'UNSTAR_FAILED', message: `取消点星失败（HTTP ${status}）。` }
    }
  } else {
    const background = crawler.settings.background
    const headless = crawler.settings.headless
    crawler.cancelIdleClose?.()
    await crawler.browser.launch({ headless, background, startUrl: 'https://github.com/stars' })
    const page = await crawler.browser.createBackgroundPage('https://github.com/stars')
    const user = await page.evalJs(`document.querySelector('a[href^="/stars/"]')?.getAttribute('href')?.split('/')[2] || ''`)
    if (!user) {
      await page.close()
      return { ok: false, code: 'LOGIN_REQUIRED', message: 'GitHub 登录态已失效，请点「登录 GitHub」重新登录。' }
    }
    let stillStarred = true
    for (let p = 1; p <= 20; p++) {
      await page.navigate(`https://github.com/stars/${user}/repositories?filter=all&page=${p}`)
      const result = await page.evalJs(`(() => {
        const f = document.querySelector('form[action="/${name}/unstar"]');
        if (!f) return { found: false, count: document.querySelectorAll('li h3 > a[href]').length };
        const token = f.querySelector('input[name="authenticity_token"]')?.value || '';
        const context = f.querySelector('input[name="context"]')?.value || 'repo_stargazers';
        return { found: true, token, context };
      })()`)
      if (!result?.found) {
        if (!result?.count) break
        continue
      }
      if (!result.token) { await page.close(); return { ok: false, code: 'UNSTAR_FAILED', message: '未取到 GitHub 表单凭据，请重试或重新登录。' } }
      status = Number(await page.evalJs(`(async () => {
        const r = await fetch('/${name}/unstar', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ authenticity_token: ${JSON.stringify(result.token)}, context: ${JSON.stringify(result.context)} }).toString(),
        });
        return r.status;
      })()`)) || 0
      stillStarred = Boolean(await page.evalJs(`(async () => {
        for (let k = 1; k <= 20; k++) {
          const r = await fetch('/stars/${user}/repositories?filter=all&page=' + k, { credentials: 'include' });
          if (!r.ok) break;
          const d = new DOMParser().parseFromString(await r.text(), 'text/html');
          const rows = Array.from(d.querySelectorAll('li h3 > a[href]'));
          if (rows.some(a => a.getAttribute('href') === '/${name}')) return true;
          if (rows.length < 30) break;
        }
        return false;
      })()`))
      break
    }
    await page.close()
    if (status === 401 || status === 403) {
      return { ok: false, code: 'LOGIN_REQUIRED', message: 'GitHub 登录态已失效，请点「登录 GitHub」重新登录。' }
    }
    if (stillStarred || (status !== 200 && status !== 204 && status !== 302 && status !== 303 && status !== 400)) {
      return { ok: false, code: 'UNSTAR_FAILED', message: `取消点星失败（HTTP ${status}），请确认 GitHub 登录态有效。` }
    }
  }
  delete tab.items[item.id]
  tab.feedOrder = (tab.feedOrder || []).filter(x => x !== item.id)
  crawler._writeJson(crawler.storePath, store)
  const prevRemote = Number(crawler.remoteCounts?.github?.count)
  if (prevRemote > 0) crawler.setRemoteCount('github', Math.max(0, prevRemote - 1))
  const outDir = path.join(crawler.outputDir, 'github')
  fs.mkdirSync(outDir, { recursive: true })
  const ordered = tab.feedOrder.map((x) => tab.items[x]).filter(Boolean)
  fs.writeFileSync(path.join(outDir, 'github.json'), JSON.stringify(ordered, null, 2), 'utf8')
  const md = [`# GitHub 点星（${ordered.length} 个）`, '']
  for (const it of ordered) {
    md.push(`## ${it.displayName}${it.datetime ? ' · ' + it.datetime : ''}`, '')
    if (it.url) md.push(`[项目](${it.url})`, '')
    if (it.text) md.push(it.text, '')
    md.push('---', '')
  }
  fs.writeFileSync(path.join(outDir, 'github.md'), md.join('\n'), 'utf8')
  const cell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const csv = ['\uFEFF站点,作者,账号,时间,正文,图片文件,互动,原帖链接']
  for (const it of ordered) csv.push(['GitHub', it.displayName, it.handle, it.datetime, it.text, '', it.metrics, it.url].map(cell).join(','))
  fs.writeFileSync(path.join(outDir, 'github.csv'), csv.join('\r\n'), 'utf8')
  return { ok: true, removed: name, totalInStore: ordered.length, source: token ? 'api' : 'page' }
}

function normalizeGitHub(repo) {
  if (!repo?.full_name) return null
  const name = repo.full_name
  const topics = Array.isArray(repo.topics) ? repo.topics.slice(0, 8).join(' · ') : ''
  const desc = cleanText(repo.description || '')
  const text = [desc, topics ? '标签：' + topics : ''].filter(Boolean).join('\n\n') || name
  const num = (v) => typeof v === 'number' ? v : Number(String(v || '').replace(/[^\d]/g, '')) || 0
  const stars = num(repo.stargazers_count)
  const forks = num(repo.forks_count)
  const metrics = [
    stars ? '★ ' + stars.toLocaleString('zh-CN') : '',
    forks ? '分支 ' + forks.toLocaleString('zh-CN') : '',
    repo.language ? repo.language : '',
    repo.archived ? '已归档' : '',
  ].filter(Boolean).join(' · ')
  return {
    id: 'github_' + name,
    url: repo.html_url || `https://github.com/${name}`,
    handle: name,
    displayName: repo.owner?.login || name.split('/')[0],
    datetime: fmtDate(repo.starred_at ? Date.parse(repo.starred_at) : (repo.pushed_at || repo.updated_at || repo.created_at)),
    text, metrics,
    fullName: name,
    images: [], imageCandidates: [], imageFiles: [], imageDetails: [],
  }
}

export async function saveSiteItems(crawler, siteKey, items, pageUrl, opts = {}) {
  const site = SITES[siteKey]
  const dl = crawler.imageDownloader
  const store = crawler.getStore()
  if (!store.tabs) store.tabs = {}
  const tabStore = store.tabs[siteKey] || { items: {}, feedOrder: [] }
  const now = new Date().toISOString()
  const remoteItems = []
  const remoteIds = new Set()
  for (const item of items) {
    if (!item?.id || remoteIds.has(item.id)) continue
    remoteIds.add(item.id)
    remoteItems.push(item)
  }

  let downloadedImages = 0
  let failedImages = 0
  for (const item of remoteItems) {
    const prev = tabStore.items[item.id]
    const urls = Array.isArray(item.imageCandidates) ? item.imageCandidates : []
    const prevDetails = Array.isArray(prev?.imageDetails) ? prev.imageDetails : []
    const prevUrls = prevDetails.map(d => d.url || d.originalUrl).filter(Boolean)
    const canReuse = prev?.imageFiles?.length && prevUrls.length >= urls.length && urls.every((u, i) => prevUrls[i] === u)
    if (canReuse) {
      item.imageFiles = prev.imageFiles
      item.imageDetails = prev.imageDetails
    } else {
      const files = []
      const details = []
      for (const u of urls.slice(0, Number(crawler.settings.maxImagesPerPost || 12))) {
        const res = await dl.download(u, `${siteKey}_${item.id}`)
        if (res?.localPath) {
          files.push(res.localPath)
          details.push({ url: u, file: res.localPath })
          downloadedImages++
        } else failedImages++
      }
      item.imageFiles = files.length ? files : (prev?.imageFiles || [])
      item.imageDetails = details.length ? details : (prev?.imageDetails || [])
    }
    delete item.imageCandidates
  }

  let added = 0
  let updated = 0
  let removed = 0
  for (const item of remoteItems) {
    const prev = tabStore.items[item.id]
    if (!prev) added++
    else if ((prev.text || '') !== (item.text || '') || (prev.metrics || '') !== (item.metrics || '') || (prev.datetime || '') !== (item.datetime || '')) updated++
    tabStore.items[item.id] = { ...prev, ...item, firstSeenAt: prev?.firstSeenAt || now, lastSeenAt: now }
  }
  if (opts.reconcile) {
    // Full remote list was fetched: mirror it exactly, including items removed on the site.
    for (const id of Object.keys(tabStore.items)) {
      if (!remoteIds.has(id)) { delete tabStore.items[id]; removed++ }
    }
    tabStore.feedOrder = remoteItems.map(i => i.id)
  } else {
    tabStore.feedOrder = [...new Set([...remoteItems.map(i => i.id), ...(tabStore.feedOrder || [])])]
  }
  store.tabs[siteKey] = tabStore
  crawler._writeJson(crawler.storePath, store)
  const remoteCount = opts.remoteCount ?? remoteItems.length
  if (opts.reconcile) crawler.setRemoteCount?.(siteKey, remoteCount)

  const outDir = path.join(crawler.outputDir, siteKey)
  fs.mkdirSync(outDir, { recursive: true })
  const ordered = tabStore.feedOrder.map((id) => tabStore.items[id]).filter(Boolean)
  fs.writeFileSync(path.join(outDir, `${siteKey}.json`), JSON.stringify(ordered, null, 2), 'utf8')
  const md = [`# ${site.label}收藏（${ordered.length} 条）`, '']
  for (const it of ordered) {
    md.push(`## ${it.displayName || it.handle || site.label}${it.datetime ? ' · ' + it.datetime : ''}`, '')
    if (it.url) md.push(`[原帖](${it.url})`, '')
    if (it.text) md.push(it.text, '')
    for (const f of (it.imageFiles || [])) md.push(`![图片](${path.basename(f)})`, '')
    md.push('---', '')
  }
  fs.writeFileSync(path.join(outDir, `${siteKey}.md`), md.join('\n'), 'utf8')
  const csvCell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const csv = ['\uFEFF站点,作者,账号,时间,正文,图片文件,互动,原帖链接']
  for (const it of ordered) {
    csv.push([
      site.label, it.displayName, it.handle, it.datetime, it.text,
      (it.imageFiles || []).join(' | '), it.metrics, it.url,
    ].map(csvCell).join(','))
  }
  fs.writeFileSync(path.join(outDir, `${siteKey}.csv`), csv.join('\r\n'), 'utf8')
  return {
    ok: true, tab: siteKey, added, updated, removed,
    totalInStore: ordered.length, remoteCount,
    reconciled: !!opts.reconcile, source: opts.source || 'page',
    downloadedImages, failedImages, url: pageUrl,
    files: {
      json: path.join(outDir, `${siteKey}.json`),
      md: path.join(outDir, `${siteKey}.md`),
      csv: path.join(outDir, `${siteKey}.csv`),
    },
  }
}

function cleanText(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}
function fmtDate(ms) {
  if (!ms) return ''
  const d = new Date(Number(ms) < 1e12 ? Number(ms) * 1000 : Number(ms))
  if (isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
function idFromUrl(u) {
  return crypto.createHash('sha1').update(String(u || '')).digest('hex').slice(0, 20)
}

function normalizeZhihu(json) {
  const out = []
  const list = Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : [])
  const walk = (obj) => {
    if (!obj || typeof obj !== 'object') return
    const target = obj.target || obj.item || obj.content || obj
    const id = String(target.id || obj.id || '')
    if (!id) return
    const question = target.question || obj.question || {}
    const title = cleanText(target.title || question.name || '')
    const body = cleanText(target.content || target.excerpt || obj.excerpt || target.detail || '')
    const text = [title, body].filter(Boolean).join('\n\n')
    if (!text) return
    const author = target.author || obj.author || {}
    const url = target.url || obj.url || (question.id ? `https://www.zhihu.com/question/${question.id}/answer/${id}` : `https://www.zhihu.com/collection/${id}`)
    const candidates = []
    for (const img of (target.images || [])) if (img?.url) candidates.push(img.url)
    const thumb = target.thumbnail || target.image_url || obj.thumbnail
    if (thumb) candidates.push(thumb)
    for (const m of String(target.content || '').matchAll(/https?:\/\/[^"\s<>]+\.(?:jpg|jpeg|png|webp)/gi)) candidates.push(m[0])
    out.push({
      id: 'zhihu_' + id, url,
      handle: author.url_token || author.name || '',
      displayName: author.name || '知乎用户',
      datetime: fmtDate(target.created || target.created_time || target.updated_time || obj.created),
      text, metrics: '',
      images: [], imageCandidates: [...new Set(candidates)], imageFiles: [], imageDetails: [],
    })
  }
  for (const row of list) {
    if (Array.isArray(row?.items)) for (const i of row.items) walk(i)
    else walk(row)
  }
  if (Array.isArray(json?.data?.items)) for (const i of json.data.items) walk(i)
  return out
}

function normalizeHeybox(json) {
  const out = []
  const links = json?.result?.links || json?.data?.links || []
  for (const entry of links) {
    const it = entry?.link || entry
    if (!it) continue
    const id = String(it.linkid || it.id || '')
    if (!id) continue
    const title = cleanText(it.title || '')
    const desc = cleanText(it.description || it.desc || it.content || it.summary || '')
    // Keep deleted / empty-text favourites as placeholders so the count matches the site's list.
    const text = [title, desc].filter(Boolean).join('\n\n') || (it.is_deleted ? '（原帖已删除）' : '（无正文）')
    const user = it.user || it.user_info || {}
    const candidates = []
    for (const img of (it.imgs || it.images || it.image_list || [])) {
      const u = typeof img === 'string' ? img : (img?.url || img?.img_url || img?.path)
      if (!u) continue
      const full = String(u).startsWith('http') ? String(u) : 'https://image.xiaoheihe.cn' + (String(u).startsWith('/') ? '' : '/') + u
      candidates.push(full.split('?')[0])
    }
    if (it.cover || it.img_url) candidates.push(it.cover || it.img_url)
    const metrics = [
      it.comment_num ? it.comment_num + ' 评论' : '',
      it.up ? it.up + ' 点赞' : '',
      it.forward_num ? it.forward_num + ' 转发' : '',
      it.feedback ? it.feedback + ' 收藏' : '',
    ].filter(Boolean).join(' · ')
    out.push({
      id: 'heybox_' + id,
      url: `https://www.xiaoheihe.cn/app/bbs/link/${id}`,
      handle: user.username || user.nickname || '',
      displayName: user.username || user.nickname || '小黑盒用户',
      datetime: fmtDate(it.create_at || it.post_time || it.create_time || it.ctime || it.modify_at || it.update_time),
      text, metrics,
      images: [], imageCandidates: [...new Set(candidates)], imageFiles: [], imageDetails: [],
    })
  }
  return out
}

SITES.zhihu.domExtractJs = `Array.from(document.querySelectorAll('.ContentItem, .List-item, article')).slice(0, 60).map((el, i) => {
  const a = el.querySelector('a[href*="/question/"], a[href*="/p/"], a[href*="/collection/"]');
  const href = a ? a.href : '';
  const text = (el.innerText || '').trim().slice(0, 4000);
  const imgs = Array.from(el.querySelectorAll('img')).map(x => x.src || x.dataset.original).filter(Boolean);
  return text ? { id: 'zhihu_dom_' + (href || i), url: href, displayName: '知乎', text, imageCandidates: imgs, imageFiles: [], imageDetails: [] } : null;
}).filter(Boolean)`

SITES.heybox.domExtractJs = `Array.from(document.querySelectorAll('.user-favour__item, .bbs-link, article')).slice(0, 60).map((el, i) => {
  const a = el.querySelector('a[href*="/app/bbs/link/"]');
  const href = a ? a.href : '';
  const text = (el.innerText || '').trim().slice(0, 4000);
  const imgs = Array.from(el.querySelectorAll('img')).map(x => x.src || x.dataset.src).filter(Boolean);
  return text ? { id: 'heybox_dom_' + (href || i), url: href, displayName: '小黑盒', text, imageCandidates: imgs, imageFiles: [], imageDetails: [] } : null;
}).filter(Boolean)`
