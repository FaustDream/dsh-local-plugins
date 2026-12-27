/** Functional test for the 通用 tab master switches (default on, immediate gating). */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('..', import.meta.url))
const source = fs.readFileSync(path.join(dir, 'client.js'), 'utf8')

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
const sandbox = {
  localStorage,
  fetch: fakeFetch,
  window: { localStorage, __ModuleLoader__: { load: (m) => { sandbox.loaded = m } } },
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

const disposed = []
const mounted = []
let renderer = null
const api = sandbox.loaded.factory(() => React)
api.apply({
  effect() {},
  plugin(plugin) {
    const entry = { plugin, dispose() { disposed.push(plugin) } }
    mounted.push(entry)
    if (plugin.apply.toString().includes('integrated-settings: general tab')) {
      plugin.apply({
        effect(fn) { fn() },
        slots: {
          inject(name, cb) { cb() },
          register(opts, render) { if (opts.key === 'dsh-local-suite') renderer = render; return () => {} },
        },
      })
    }
    return entry
  },
})
assert.equal(mounted.length, 17, 'seventeen child plugins mounted by default')
assert.ok(renderer, 'integrated settings slot registered')

reset()
renderTree()
await new Promise(r => setTimeout(r, 0))
renderTree()
await new Promise(r => setTimeout(r, 0))
const checkboxes = renderTree().filter(n => n.type?.name === 'SuiteSwitch' && n.props?.switchKey)
assert.equal(checkboxes.length, 15, 'fourteen small features plus the host-side archive tools switch')
assert.ok(checkboxes.every(c => c.props.checked === true), 'all switches default on')
assert.deepEqual(checkboxes.map(c => c.props.switchKey), [
  'visibility', 'conversationTabs', 'folderChat', 'workspaceArchives', 'fileEditor', 'skills', 'effortSlider', 'referenceCollapse', 'marketExpand', 'archiveManager', 'briefSidebar', 'billionContext', 'promptEnhance', 'rewind', 'archiveTools',
])
assert.ok(fetchLog.some(c => c.method === 'GET' && c.url === '/api/local-suite/archive-tools'), 'archive tools switch loads host state on mount')

// Turning off visibility disposes both visibility child plugins immediately.
const visibility = checkboxes.find(c => c.props.switchKey === 'visibility')
visibility.props.onChange(false)
await Promise.resolve()
assert.ok(disposed.some(p => p.apply.toString().includes('sidebar-tidy')), 'sidebar-tidy disposed')
assert.ok(disposed.some(p => p.apply.toString().includes('entry-menu')), 'entry-menu disposed')
assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1')).visibility, false, 'switch persisted')
const referenceCollapse = checkboxes.find(c => c.props.switchKey === 'referenceCollapse')
referenceCollapse.props.onChange(false)
await Promise.resolve()
assert.ok(disposed.some(p => p.apply.toString().includes("id: 'reference-collapse'")), 'reference-collapse disposed')
assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1')).referenceCollapse, false, 'referenceCollapse switch persisted')
const marketExpand = checkboxes.find(c => c.props.switchKey === 'marketExpand')
marketExpand.props.onChange(false)
await Promise.resolve()
assert.ok(disposed.some(p => p.apply.toString().includes("id: 'market-expand'")), 'market-expand disposed')
assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1')).marketExpand, false, 'marketExpand switch persisted')
const archiveManager = checkboxes.find(c => c.props.switchKey === 'archiveManager')
archiveManager.props.onChange(false)
await Promise.resolve()
assert.ok(disposed.some(p => Array.isArray(p.inject) && p.inject.includes('typert') && p.inject.includes('workspaces')), 'archive-manager disposed')
assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1')).archiveManager, false, 'archiveManager switch persisted')
const briefSidebar = checkboxes.find(c => c.props.switchKey === 'briefSidebar')
briefSidebar.props.onChange(false)
await Promise.resolve()
assert.ok(disposed.some(p => p.apply.toString().includes('brief-sidebar: settings tab')), 'brief-sidebar disposed')
assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1')).briefSidebar, false, 'briefSidebar switch persisted')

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
console.log('PASS 通用 master switches default on and gate child plugins')
