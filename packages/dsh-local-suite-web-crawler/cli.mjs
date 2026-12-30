#!/usr/bin/env node
// Standalone CLI for dsh-web-crawler — runs fully WITHOUT AI or DSH.
// Examples:
//   node cli.mjs login                      # one-time login in isolated browser
//   node cli.mjs crawl                      # X bookmarks incremental + image downloads
//   node cli.mjs crawl --tab likes          # X likes
//   node cli.mjs session_save / session_load
//   node cli.mjs status | close
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { WebCrawler } from './lib/crawler.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const cmd = args[0] || 'crawl'
const getFlag = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : def
}
const hasFlag = (name) => args.includes(`--${name}`)

const crawler = new WebCrawler({
  dataDir: getFlag('dataDir', path.join(here, 'data')),
  outputDir: getFlag('outputDir', path.join(here, 'output')),
  debugPort: Number(getFlag('port', 9377)),
})

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function restrictFileAcl(file) {
  try {
    const user = process.env.USERNAME || process.env.USERDOMAIN
    if (user) execFileSync('icacls', [file, '/inheritance:r', '/grant:r', `${user}:F`], { stdio: 'ignore', timeout: 5000 })
  } catch {}
}

try {
  let result
  if (cmd === 'login') {
    result = await crawler.login({ startUrl: getFlag('url', 'https://x.com/i/bookmarks') })
  } else if (cmd === 'status') {
    result = await crawler.status()
  } else if (cmd === 'close') {
    result = await crawler.closeBrowser()
  } else if (cmd === 'session_save') {
    // Back up X session cookies from the isolated browser profile (never daily Chrome)
    await crawler.browser.launch({ headless: false, background: true, startUrl: 'about:blank' })
    await crawler.browser.connect()
    const res = await crawler.browser.cdp.send('Storage.getCookies')
    const cookies = (res.cookies || []).filter(c => /(^|\.)x\.com$/.test(c.domain))
    const out = path.join(crawler.dataDir, 'x-session.json')
    fs.writeFileSync(out, JSON.stringify({ savedAt: new Date().toISOString(), cookies }, null, 2), 'utf8')
    restrictFileAcl(out)
    result = { ok: true, file: out, cookieCount: cookies.length, hasAuthToken: cookies.some(c => c.name === 'auth_token'), note: '包含登录凭据，请妥善保管（已限制为当前用户可读）。' }
  } else if (cmd === 'session_load') {
    const file = getFlag('file', path.join(crawler.dataDir, 'x-session.json'))
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!Array.isArray(data.cookies) || !data.cookies.some(c => c.name === 'auth_token')) throw new Error('会话备份中没有 auth_token')
    await crawler.browser.launch({ headless: false, startUrl: 'https://x.com/i/bookmarks' })
    await crawler.browser.connect()
    await crawler.browser.cdp.send('Storage.setCookies', { cookies: data.cookies })
    await crawler.browser.getPageSession('x.com')
    await crawler.browser.navigate('https://x.com/i/bookmarks')
    await sleep(5000)
    const s = await crawler.browser.eval('({ url: location.href, articles: document.querySelectorAll("article").length })')
    result = { ok: true, restoredCookies: data.cookies.length, page: s, note: '会话已恢复到插件独立浏览器目录。' }
  } else {
    result = await crawler.crawl({
      tab: getFlag('tab', 'bookmarks'),
      mode: hasFlag('full') ? 'full' : getFlag('mode', crawler.settings.mode || 'sync'),
      limit: Number(getFlag('limit', 0)),
      headless: hasFlag('headless') ? true : (hasFlag('headed') ? false : undefined),
      downloadImages: !hasFlag('no-images'),
      interactiveLogin: hasFlag('headed') || hasFlag('login'),
      outputDir: getFlag('outputDir', undefined),
    })
  }
  console.log(JSON.stringify(result, null, 2))
  process.exitCode = result.ok === false ? 2 : 0
} catch (err) {
  console.error(err?.stack || String(err))
  process.exitCode = 1
} finally {
  crawler.browser.cdp?.close()
}
