// Optional bootstrap: import x.com cookies from DSH's agent browser (NOT daily Chrome)
// into the plugin's dedicated browser profile so you don't need to log in twice.
// Usage: node scripts/import-dsh-session.mjs --port 8525
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BrowserManager, httpJson, CdpClient } from '../lib/cdp.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const idx = args.indexOf('--port')
const srcPort = idx >= 0 ? Number(args[idx + 1]) : 8525
const dataDir = path.resolve(here, '..', 'data')

const srcInfo = await httpJson(srcPort, '/json/version')
const srcCdp = await new CdpClient(srcInfo.webSocketDebuggerUrl).connect()
const cookieRes = await srcCdp.send('Storage.getCookies')
const cookies = (cookieRes.cookies || [])
  .filter((c) => /(^|\.)x\.com$/.test(c.domain) || /(^|\.)twitter\.com$/.test(c.domain))
  .map((c) => ({
    name: c.name,
    value: c.value,
    domain: c.domain,
    path: c.path || '/',
    secure: !!c.secure,
    httpOnly: !!c.httpOnly,
    ...(c.sameSite && ['Strict', 'Lax', 'None'].includes(c.sameSite) ? { sameSite: c.sameSite } : {}),
    ...(c.expires && c.expires > 0 ? { expires: c.expires } : {}),
  }))
srcCdp.close()
console.log('Source X cookies found:', cookies.length, 'has auth_token:', cookies.some(c => c.name === 'auth_token'))
if (!cookies.some(c => c.name === 'auth_token')) {
  console.error('No auth_token in source browser; not logged in there?')
  process.exit(2)
}

const bm = new BrowserManager({ dataDir, debugPort: 9377, headless: false })
await bm.launch({ headless: false, startUrl: 'https://x.com/i/bookmarks' })
await bm.connect()
await bm.cdp.send('Storage.setCookies', { cookies })
await bm.getPageSession('x.com')
await bm.navigate('https://x.com/i/bookmarks')
await new Promise(r => setTimeout(r, 6000))
const urlRes = await bm.eval('({ url: location.href, title: document.title, articles: document.querySelectorAll("article").length, tabs: Array.from(document.querySelectorAll("[role=tab]")).map(t => t.innerText + ":" + t.getAttribute("aria-selected")) })')
console.log('Imported & navigated:', JSON.stringify(urlRes, null, 2))
bm.cdp.close()
process.exit(0)
