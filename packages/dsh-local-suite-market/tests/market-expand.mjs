/** 拆分后 dsh-local-suite-market 子包：host 路由、updater 助手与 client 设置分区检查。 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

const dir = fileURLToPath(new URL('..', import.meta.url))
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-expand-test-'))
process.env.DSH_HOME = tmp

// Prepare an isolated profile with one link dependency and one npm dependency.
const profileDir = path.join(tmp, 'profiles', 'desktop')
fs.mkdirSync(profileDir, { recursive: true })
fs.writeFileSync(path.join(profileDir, 'package.json'), JSON.stringify({
  name: 'profile', private: true,
  dependencies: { 'my-link-plugin': 'link:./plugins/my-link-plugin', dshmarket: '1.90.0' },
  dsh: { profile: { bundles: ['dshmarket'] } },
}, null, 2))

const host = await import('../host-market-expand.js?test=' + Date.now())
assert.equal(host.inject[0], 'webServer')
let route = null
const effects = []
const ctx = {
  get(name) { return name === 'profileContext' ? { name: 'desktop', dir: profileDir } : undefined },
  effect(fn, label) { effects.push(label); const dispose = fn(); assert.equal(typeof dispose, 'function') },
  webServer: { register(r) { route = r; return () => { route = null } } },
}
host.apply(ctx)
assert.ok(route && route.path === '/market-expand' && typeof route.handler === 'function', 'webServer prefix route registered')
assert.ok(effects.includes('market-expand: /market-expand routes'), 'route cleanup bound to ctx.effect')

function mockRes() {
  return {
    status: 0, body: null, headers: {},
    writeHead(s, h) { this.status = s; this.headers = h },
    end(b) { this.body = b ? JSON.parse(Buffer.from(b).toString('utf8')) : null },
  }
}
// GET /state resolves profile link plugins.
let res = mockRes()
await route.handler({ method: 'GET', url: '/market-expand/state', headers: {} }, res)
assert.equal(res.status, 200)
assert.equal(res.body.ok, true)
assert.deepEqual(res.body.plugins.map(p => p.name), ['my-link-plugin'])

// CSRF guard blocks cross-site POST before any mutation.
const before = fs.existsSync(path.join(tmp, 'market-expand', 'config.json')) ? fs.readFileSync(path.join(tmp, 'market-expand', 'config.json'), 'utf8') : ''
const forbidden = new Promise((resolve) => {
  const req = { method: 'POST', url: '/market-expand/source', headers: { host: '127.0.0.1:4547', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }, on() {} }
  const r = mockRes()
  Promise.resolve(route.handler(req, r)).then(() => { setTimeout(() => resolve(r), 20) })
})
const fRes = await forbidden
assert.equal(fRes.status, 403, 'cross-site POST rejected with 403')
assert.equal(fs.existsSync(path.join(tmp, 'market-expand', 'config.json')), before !== '')

// Same-origin POST /source writes isolated config; POST /update with empty names returns 400.
const sourceRes = await new Promise((resolve) => {
  const r = mockRes()
  let onData, onEnd
  const req = { method: 'POST', url: '/market-expand/source', headers: { host: '127.0.0.1:4547', origin: 'http://127.0.0.1:4547' }, on(ev, cb) { if (ev === 'data') onData = cb; if (ev === 'end') onEnd = cb } }
  Promise.resolve(route.handler(req, r))
  setTimeout(() => { onData(Buffer.from(JSON.stringify({ name: 'my-link-plugin', kind: 'npm', value: 'my-link-plugin' }))); onEnd(); setTimeout(() => resolve(r), 20) }, 5)
})
assert.equal(sourceRes.status, 200)
assert.equal(sourceRes.body.ok, true)
const savedCfg = JSON.parse(fs.readFileSync(path.join(tmp, 'market-expand', 'config.json'), 'utf8'))
assert.equal(savedCfg.sources['my-link-plugin'].value, 'my-link-plugin')

// Pure helpers of the detached updater module.
const updater = await import('../host-market-expand-updater.mjs')
assert.equal(updater.classifyFailure({ timedOut: true }), 'timeout')
assert.equal(updater.classifyFailure({ err: 'ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED' }), 'allow-builds')
assert.equal(updater.cliFailureMayFallback({ err: 'EBADENGINE unsupported engine' }, 'failed'), false)
const retry = updater.selectRetryTargets([{ name: 'a' }, { name: 'b' }, { name: 'c' }], [
  { name: 'a', ok: false, reason: 'lock' },
  { name: 'b', ok: false, reason: 'not-found' },
])
assert.deepEqual(retry.map(x => x.name), ['a'], 'only retryable failures are retried; 404 is not retried')
const crashFile = path.join(tmp, 'crash-test-web-boot.log')
fs.writeFileSync(crashFile, 'web boot: 1 entry did not activate\nbad-plugin: failed to activate: boom\n', 'utf8')
assert.ok(Array.from(updater.parseWebBootCrash(crashFile)).includes('bad-plugin'), 'crash log parser finds failing plugin name')

// Client 侧：主包 hub + 市场子包两阶段加载，校验开关、设置分区与清理。
const { hub } = loadCore()
const { loaded, source: clientSource, mounted } = loadFeatureMounted('dsh-local-suite-market', hub)
assert.equal(loaded.id, 'dsh-local-suite-market', 'market feature bundle keeps its own module id')
assert.equal(mounted.length, 1, 'market-expand child plugin mounted')
assert.ok(clientSource.includes("mountGated('market-expand', make_market_expand, 'marketExpand')"), 'gated by 通用 master switch')
const mainDir = path.join(path.dirname(dir), 'dsh-local-suite')
const mainClientSource = fs.readFileSync(path.join(mainDir, 'client.js'), 'utf8')
assert.ok(mainClientSource.includes("'marketExpand', '批量更新与本地插件维护'"), 'listed in 小功能一览')
assert.ok(mainClientSource.includes('marketExpand: true'), 'switch defaults on')

const noop = () => {}
const listeners = { addEventListener: noop, removeEventListener: noop }
const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat() }),
  useState: (v) => [typeof v === 'function' ? v() : v, noop],
  useRef: (v) => ({ current: v }),
  useEffect: () => {},
  useSyncExternalStore: () => [],
  Component: class {},
}
const observerState = { created: 0, disconnected: 0 }
class StubObserver {
  constructor() { observerState.created++ }
  observe() {}
  disconnect() { observerState.disconnected++ }
}
Object.assign(globalThis.window, {
  ...listeners, MutationObserver: StubObserver, setTimeout, clearTimeout, setInterval, clearInterval,
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
})
globalThis.document = {
  ...listeners, body: { appendChild: noop }, documentElement: {},
  querySelectorAll: () => [], getElementById: () => null,
  createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }),
}
const sections = new Map()
const localHub = {
  ...hub,
  suiteReact: React,
  suite: {
    ...hub.suite,
    registerSettingsSection(s) { sections.set(s.id, s); return () => sections.delete(s.id) },
  },
}
const uiPlugins = []
loaded.factory(id => id === 'dsh-local-suite-hub' ? localHub
  : id === 'react' ? React
    : id === 'react-dom' ? { createPortal: x => x }
      : {}).apply({
  plugin(plugin) { uiPlugins.push(plugin); return Promise.resolve() },
  effect: fn => fn(),
})
const uiMe = uiPlugins[0]
assert.deepEqual(Array.from(mounted[0].inject), [], 'client market-expand needs no Cordis service injection')
assert.equal(uiPlugins.length, 1, 'market-expand child plugin mounted')
const effectLabels = []
let cleanupFn = null
uiMe.apply({ effect(fn, label) { effectLabels.push(label); cleanupFn = fn() } })
assert.equal(sections.get('market-expand').tab, 'market')
assert.equal(sections.get('market-expand').order, 30)
assert.equal(sections.get('market-expand').title(), '批量更新与 DSH 本体')
assert.ok(effectLabels.includes('market-expand: client cleanup'))
assert.equal(sections.has('market-expand'), true)
cleanupFn()
assert.equal(sections.has('market-expand'), false, 'disposing child plugin unregisters its market section')
assert.ok(observerState.created >= 1 && observerState.disconnected === observerState.created, 'dispose disconnects DOM MutationObserver')

const sectionNode = (() => {
  // Re-apply to render section UI
  const labels = []
  uiMe.apply({ effect(fn, label) { labels.push(label); return fn() } })
  const s = sections.get('market-expand')
  const node = s.render({})
  return node.type(node.props)
})()
const text = JSON.stringify(sectionNode, (k, v) => typeof v === 'function' ? (v.name || '[fn]') : v)
for (const label of ['批量更新 npm / GitHub 插件', '检测本地 link 插件更新', '排队安装已下载的 DSH 更新', 'DSH 桌面端待安装包']) {
  assert.ok(text.includes(label), `settings renders ${label}`)
}

fs.rmSync(tmp, { recursive: true, force: true })
console.log('PASS merged market-expand host routes, CSRF, updater helpers and client section')
