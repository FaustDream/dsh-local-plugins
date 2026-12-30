/** 通用 tab 总开关的功能测试：第一部分在核心包内验证 UI 列表与持久化，
 *  第二部分逐包验证「开关关闭 → 该包子插件立即 dispose、开关打开 → 重新挂载」。无需 DSH。 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { loadCore, loadFeature } from './test-kit.mjs'

const dir = fileURLToPath(new URL('..', import.meta.url))
const source = fs.readFileSync(path.join(dir, 'client.js'), 'utf8')

// ---- minimal stateful hooks runtime ----
const createElement = (type, props, ...children) => ({
  type,
  props: { ...(props ?? {}), children: children.flat() },
  children: children.flat(),
})
// Each component type gets its own hook store, mirroring React's per-instance hooks.
const stores = new Map()
let hooks = new Map()
let effectRan = new Set()
let index = 0
let effectIndex = 0
const reset = () => { stores.clear() }
const useState = (initial) => {
  const i = index++
  const store = hooks
  if (!store.has(i)) store.set(i, typeof initial === 'function' ? initial() : initial)
  return [store.get(i), (v) => store.set(i, typeof v === 'function' ? v(store.get(i)) : v)]
}
const useRef = (v) => {
  const i = index++
  const store = hooks
  if (!store.has(i)) store.set(i, { current: v })
  return store.get(i)
}
const useEffect = (fn) => {
  const i = effectIndex++
  const ran = effectRan
  if (!ran.has(i)) { ran.add(i); fn() }
}
const useLayoutEffect = () => {}
const useSyncExternalStore = (subscribe, get) => {
  const i = index++
  const store = hooks
  if (!store.has(i)) {
    const box = { value: get(), unsub: subscribe(() => { box.value = get() }) }
    store.set(i, box)
  }
  return store.get(i).value
}
const React = {
  createElement, useState, useRef, useEffect, useLayoutEffect, useSyncExternalStore,
  Component: class { constructor(props) { this.props = props } },
}
const storage = new Map()
const localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) }
const fetchLog = []
let hostArchiveTools = true
const fakeFetch = async (url, init = {}) => {
  fetchLog.push({ url: String(url), method: init.method || 'GET', headers: init.headers || {}, body: init.body })
  if (String(url) !== '/api/local-suite/archive-tools') throw new Error('unexpected url ' + url)
  if ((init.method || 'GET') === 'POST') hostArchiveTools = JSON.parse(init.body).enabled
  return { ok: true, status: 200, json: async () => ({ enabled: hostArchiveTools }) }
}

// ---- core harness ----
const sandbox = {
  localStorage,
  fetch: fakeFetch,
  window: { localStorage, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {}, addEventListener: () => {}, removeEventListener: () => {}, __ModuleLoader__: { load: m => { sandbox.loaded = m } } },
  console,
}
vm.createContext(sandbox)
vm.runInContext(source, sandbox, { filename: 'client.js' })

const collect = (node, out = []) => {
  if (Array.isArray(node)) { for (const item of node) collect(item, out); return out }
  if (!node || typeof node !== 'object') return out
  if (typeof node.type === 'function') {
    if (node.type.name === 'SuiteSwitch') { out.push(node); return out }
    if (node.type.prototype && typeof node.type.prototype.render === 'function') {
      const inst = new node.type(node.props)
      inst.setState = () => {}
      return collect(inst.render(), out)
    }
    let store = stores.get(node.type)
    if (!store) { store = { hooks: new Map(), effectRan: new Set() }; stores.set(node.type, store) }
    hooks = store.hooks
    effectRan = store.effectRan
    index = 0
    effectIndex = 0
    return collect(node.type(node.props), out)
  }
  out.push(node)
  for (const child of node.children ?? []) collect(child, out)
  return out
}
const renderTree = () => collect(renderer())

const cleanups = []
const childPlugins = []
const api = sandbox.loaded.factory(() => React)
api.apply({
  effect() {},
  plugin(pluginDef) { childPlugins.push(pluginDef); return { then: resolve => resolve() } },
})
const suite = sandbox.loaded.provides['dsh-local-suite-hub']().suite
const tabs = () => new Map(suite.getSettingsTabs().map(t => [t.id, t]))
assert.equal(childPlugins.length, 1, 'core bundle mounts only the integrated-settings child plugin')
const integrated = childPlugins[0]
assert.ok(Array.isArray(integrated.inject) && integrated.inject.length === 1 && integrated.inject[0] === 'slots', 'integrated-settings keeps its slots-only inject')
let renderer = null
integrated.apply({
  effect(fn, label) { const d = fn(); cleanups.push({ label, dispose: d }); return d },
  slots: {
    inject(name, cb) { cb() },
    register(opts, render) { if (opts.key === 'dsh-local-suite') renderer = render; return () => {} },
  },
})

reset()
renderTree()
await new Promise(r => setTimeout(r, 0))
renderTree()
await new Promise(r => setTimeout(r, 0))
const checkboxes = renderTree().filter(n => n.type?.name === 'SuiteSwitch' && n.props?.switchKey)
assert.equal(checkboxes.length, 17, 'sixteen small features plus the host-side archive tools switch')
assert.ok(checkboxes.every(c => c.props.checked === true), 'all switches default on')
assert.deepEqual(checkboxes.map(c => c.props.switchKey), [
  'visibility', 'conversationTabs', 'folderChat', 'workspaceArchives', 'fileEditor', 'skills', 'effortSlider', 'referenceCollapse', 'marketExpand', 'archiveManager', 'briefSidebar', 'billionContext', 'promptEnhance', 'rewind', 'webCrawler', 'notifyMe', 'archiveTools',
])
assert.ok(fetchLog.some(c => c.method === 'GET' && c.url === '/api/local-suite/archive-tools'), 'archive tools switch loads host state on mount')

// Total switches only flip shared state and persist; the child dispose they
// trigger belongs to the owning package and is covered per package below.
const persistence = [
  ['visibility', 'sidebar-tidy'], ['referenceCollapse', 'reference-collapse'],
  ['marketExpand', 'market-expand'], ['archiveManager', 'archive-manager'], ['briefSidebar', 'brief-sidebar'],
  ['webCrawler', 'web-crawler'],
  ['notifyMe', 'notify-me'],
]
for (const [key, featureId] of persistence) {
  const box = checkboxes.find(c => c.props.switchKey === key)
  assert.ok(box, `${key} switch is listed in 通用`)
  box.props.onChange(false)
  await Promise.resolve()
  assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1'))[key], false, `${key} switch persisted`)
  box.props.onChange(true)
  await Promise.resolve()
  assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1'))[key], true, `${key} switch restores`)
}

// Archive chat tools switch talks to the host route (not localStorage) and flips live.
const archiveTools = checkboxes.find(c => c.props.switchKey === 'archiveTools')
archiveTools.props.onChange(false)
await new Promise(r => setTimeout(r, 0))
const post = fetchLog.find(c => c.method === 'POST' && c.url === '/api/local-suite/archive-tools')
assert.ok(post, 'toggling archive tools POSTs to the host route')
assert.equal(post.headers['x-local-suite-settings'], '1', 'POST carries the settings guard header')
assert.deepEqual(JSON.parse(post.body), { enabled: false })
assert.equal(hostArchiveTools, false, 'host state turned off')
const afterOff = renderTree().filter(n => n.type?.name === 'SuiteSwitch' && n.props?.switchKey === 'archiveTools')
assert.equal(afterOff[0].props.checked, false, 'switch reflects host state after toggle')
assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1')).archiveTools, undefined, 'host-side toggle is not stored in browser localStorage')
afterOff[0].props.onChange(true)
await new Promise(r => setTimeout(r, 0))
assert.equal(hostArchiveTools, true, 'toggling back restores tools')

// ---- per-package gating: 开关只作用于自己组件行的子插件 ----
function tolerant() {
  return new Proxy(function () {}, {
    get(target, prop) {
      if (prop === 'then' || prop === Symbol.toPrimitive) return undefined
      return tolerant
    },
    apply() { return tolerant() },
    construct() { return {} },
  })
}
const GATED = [
  ['dsh-local-suite-sidebar', 'visibility', 2],
  ['dsh-local-suite-sidebar', 'referenceCollapse', 1],
  ['dsh-local-suite-sidebar', 'conversationTabs', 1],
  ['dsh-local-suite-files', 'fileEditor', 1],
  ['dsh-local-suite-skills', 'skills', 1],
  ['dsh-local-suite-effort', 'effortSlider', 1],
  ['dsh-local-suite-market', 'marketExpand', 1],
  ['dsh-local-suite-archive', 'archiveManager', 1],
  ['dsh-local-suite-brief', 'briefSidebar', 1],
  ['dsh-local-suite-context', 'billionContext', 1],
  ['dsh-local-suite-prompt', 'promptEnhance', 1],
  ['dsh-local-suite-rewind', 'rewind', 1],
  ['dsh-local-suite-web-crawler', 'webCrawler', 1],
  ['dsh-local-suite-notify-me', 'notifyMe', 1],
]
for (const [pkg, key, gatedCount] of GATED) {
  const { hub } = loadCore()
  hub.setSuiteSwitch(key, true)
  const res = loadFeature(pkg, hub)
  const mounted = []
  const disposed = []
  const track = plugin => {
    const wrapped = Object.create(plugin, {
      dispose: { value() { disposed.push(plugin); return typeof plugin.dispose === 'function' ? plugin.dispose() : undefined } },
    })
    mounted.push(wrapped)
    return wrapped
  }
  res.api.apply({
    plugin: track,
    effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {} },
  })
  assert.ok(mounted.length >= gatedCount, `${pkg} mounts at least ${gatedCount} child plugins by default (got ${mounted.length})`)
  assert.ok(mounted.every(p => !JSON.stringify(p.inject ?? []).includes('betterSidebar')), `${pkg} children avoid retired betterSidebar`)
  const baseline = mounted.length

  hub.setSuiteSwitch(key, false)
  await new Promise(r => setTimeout(r, 0))
  assert.equal(disposed.length, gatedCount, `${pkg}: ${key} switch disposes its ${gatedCount} child plugin(s) immediately`)
  assert.equal(mounted.length, baseline, `${pkg}: ${key} switch off does not mount anything new`)

  hub.setSuiteSwitch(key, true)
  await new Promise(r => setTimeout(r, 0))
  assert.equal(mounted.length, baseline + gatedCount, `${pkg}: ${key} switch on remounts the gated children`)
  assert.equal(disposed.length, gatedCount, `${pkg}: no extra dispose while switching back on`)
  assert.ok(mounted.slice(baseline).every(p => typeof p.apply === 'function'), `${pkg}: remounted children are plugin objects`)
}

console.log('PASS 通用 master switches default on, persist, and gate each component row in place')
