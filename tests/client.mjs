/**
 * Structural tests for the client half: registration, locale keys, and the
 * built-in-browser delegation path. No browser or running DSH required.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')

let loaded = null
globalThis.window = { __ModuleLoader__: { load: module => { loaded = module } } }

const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  useEffect: () => {},
  useRef: value => ({ current: value }),
  useState: value => [typeof value === 'function' ? value() : value, () => {}],
}
const requireStub = id => {
  if (id === 'react') return React
  throw new Error(`unexpected require: ${id}`)
}
new Function('window', source)(globalThis.window)
if (loaded === null) throw new Error('client.js did not call __ModuleLoader__.load')

const slots = []
const locales = []
const ctx = {
  effect: fn => { fn(); return () => {} },
  locale: {
    register: (ns, dict) => { locales.push({ ns, dict }) },
    bind: ns => key => locales.find(l => l.ns === ns)?.dict?.zh?.[key] ?? `MISSING:${key}`,
  },
  slots: {
    inject: (_slot, fn) => { fn() },
    register: (options, component) => { slots.push({ options, component }); return () => {} },
  },
  layout: { selectPanel: () => {} },
  sidebarRight: { commandTarget: () => ({ sessionId: 's1', paneId: 'p1' }), openTabIn: () => {}, toggleFullscreen: () => {} },
  uiSession: { adapter: { current: { getSnapshot: () => ({ key: 's1' }) } } },
}
const api = loaded.factory(requireStub)
api.apply(ctx)

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

check('module id', loaded.id === 'dsh-browser-hub')
check('injects layout and sidebar services', ['layout', 'sidebarRight', 'uiSession'].every(k => api.inject.includes(k)))
check('registers two slots', slots.length === 2, String(slots.length))
const main = slots.find(s => s.options.name === 'main')
const nav = slots.find(s => s.options.name === 'sidebar.panellist')
check('main slot key', main?.options.key === 'browser-hub')
check('nav slot id', nav?.options.id === 'browser-hub')
check('both slots have components', typeof main?.component === 'function' && typeof nav?.component === 'function')

const zh = locales.find(l => l.ns === 'browser-hub')?.dict?.zh ?? {}
const en = locales.find(l => l.ns === 'browser-hub')?.dict?.en ?? {}
const used = [...source.matchAll(/\bt\('([^']+)'\)/g)].map(m => m[1])
check('every t() key exists in zh', used.every(k => k in zh))
check('every t() key exists in en', used.every(k => k in en))
check('zh and en key sets match', JSON.stringify(Object.keys(zh).sort()) === JSON.stringify(Object.keys(en).sort()))

check('returns to Conversation before opening browser', source.includes('layout.selectPanel(null)'))
check('opens built-in browser tab with URL', source.includes("openTabIn(target.sessionId, 'browser', { params: { url }"))
check('makes rightbar fullscreen', source.includes('sidebar.toggleFullscreen(ready)'))
check('does not create a DOM webview', !source.includes("createElement('webview')"))

const outer = main.component({ t: key => zh[key] ?? key })
const panel = typeof outer.type === 'function' ? outer.type(outer.props) : outer
check('panel renders', panel?.type === 'div')

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
