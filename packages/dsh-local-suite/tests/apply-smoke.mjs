/** Smoke-test the workspace-show-files child apply() with a mock context. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')
let loaded
globalThis.window = { __ModuleLoader__: { load: m => { loaded = m } } }
new Function('window', source)(globalThis.window)

const stub = new Proxy(function () {}, { get: () => stub, apply: () => stub, construct: () => ({}) })
const api = loaded.factory(id => stub)

// Capture child plugins by wrapping ctx.plugin
const children = []
api.apply({ plugin: p => children.push(p) })
const feature = children.find(p => Array.isArray(p.inject) && p.inject.includes('contextMenus') && p.inject.includes('sidebarRight'))
if (!feature) { console.log('FAIL no show-files child'); process.exit(1) }

const calls = []
const ctx = {
  effect: (fn, label) => { calls.push('effect:' + label); const d = fn(); return typeof d === 'function' ? d : () => {} },
  locale: {
    register: (ns) => { calls.push('locale.register:' + ns); return () => {} },
    bind: () => (k) => k,
  },
  slots: {
    inject: (name, cb) => { calls.push('slots.inject:' + name); try { cb() } catch (e) { calls.push('ERR:' + e.message) } },
    register: (opts, render) => { calls.push('slots.register:' + opts.name + ':' + (opts.key || opts.id || '')); return () => {} },
  },
  sidebarRightTabs: { register: (def) => { calls.push('tabs.register:' + def.id + ':' + def.kind); return () => {} } },
  contextMenus: { register: (def) => { calls.push('menus.register:' + def.target + ':' + def.id); return () => {} } },
  sidebarRight: { openTab: () => {} },
  inject: (deps, cb) => { calls.push('inject:' + deps.join(',')); cb(ctx) },
  slots_ok: true,
}
try {
  feature.apply(ctx)
  console.log('apply OK')
} catch (error) {
  console.log('FAIL apply threw:', error && error.stack || error)
  process.exitCode = 1
}
console.log(calls.join('\n'))
