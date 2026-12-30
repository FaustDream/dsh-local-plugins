import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-apply-test-'))
const tools = {}
const routes = {}
const ctx = {
  tools: { register: (t) => { tools[t.name] = t; return () => { delete tools[t.name] } } },
  connection: { fetch: { register: (r) => { routes[r.path] = r; return () => { delete routes[r.path] } } } },
  effect: () => {},
}

apply(ctx, { dataDir: tmp, outputDir: path.join(tmp, 'output') })

assert.deepEqual(Object.keys(tools).sort(), ['web_crawl', 'x_bookmarks'])
assert.deepEqual(Object.keys(routes).sort(), ['/api/web-crawler/action', '/api/web-crawler/image', '/api/web-crawler/items'])

const params = tools.web_crawl.parameters.properties
assert.ok(!params.action.enum.includes('scrape_page'))
assert.ok(!params.site.enum.includes('page'))
assert.ok(!('scrollRounds' in params))
assert.ok(!('autoCrawl' in params))
assert.ok(!('intervalMinutes' in params))

const cfg = await tools.web_crawl.execute({ action: 'configure', downloadImages: false, autoCrawl: true, intervalMinutes: 5 })
assert.equal(cfg.ok, true)
assert.equal(cfg.settings.downloadImages, false)
assert.ok(!('autoCrawl' in cfg.settings))
assert.ok(!('intervalMinutes' in cfg.settings))
assert.ok(!('nextAutoCrawlInMinutes' in cfg))

const res = await routes['/api/web-crawler/items'].fetch(new Request('http://localhost/api/web-crawler/items?tab=github'))
assert.equal(res.status, 200)
const body = await res.json()
assert.ok(!('autoCrawl' in body.settings))
assert.ok(!('intervalMinutes' in body.settings))

// UI preference actions ride the action route without reaching the agent-facing tool
const actionRoute = routes['/api/web-crawler/action']
const postAction = (payload) => actionRoute.fetch(new Request('http://localhost/api/web-crawler/action', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(payload),
}))
const ui0 = await postAction({ action: 'getUi' })
assert.deepEqual(await ui0.json(), { showFooter: true })
const ui1 = await postAction({ action: 'configureUi', showFooter: false })
assert.deepEqual(await ui1.json(), { showFooter: false })
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, 'uisettings.json'), 'utf8')), { showFooter: false })
const ui2 = await postAction({ action: 'getUi' })
assert.deepEqual(await ui2.json(), { showFooter: false })
const ui3 = await postAction({ action: 'configureUi', showFooter: true })
assert.deepEqual(await ui3.json(), { showFooter: true })
const ui4 = await postAction({ action: 'getUi' })
assert.deepEqual(await ui4.json(), { showFooter: true })

fs.rmSync(tmp, { recursive: true, force: true })
console.log('apply.test.mjs: ALL PASSED')
