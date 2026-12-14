/**
 * Structural tests for the client half. No browser or DSH required.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')

let loaded = null
globalThis.window = { __ModuleLoader__: { load: module => { loaded = module } } }
globalThis.localStorage = { getItem: () => '', setItem: () => {} }

const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  useEffect: () => () => {},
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
  uiSession: { adapter: { current: { getSnapshot: () => ({ key: 's1' }) } } },
  sessions: { list: { getSnapshot: () => ({ byId: { s1: { id: 's1', retainedBy: { mainView: 1 } } } }) } },
}
const api = loaded.factory(requireStub)
api.apply(ctx)

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

check('module id', loaded.id === 'dsh-browser-hub')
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

check('uses main host browser API', source.includes('dshDesktop?.browser?.mainViews') && source.includes("protocolVersion !== 1"))
check('acquires one lease per session', source.includes('bridge.acquire(`session:${sessionId}`)'))
check('syncs viewport bounds', source.includes('bridge.setBounds(lease, bounds)') && source.includes('new ResizeObserver'))
check('releases lease on unmount', source.includes('void bridge.release(held).catch(() => {})'))
check('does not create DOM webview', !source.includes("createElement('webview')"))
check('does not delegate to right sidebar', !source.includes('openTabIn') && !source.includes('toggleFullscreen') && !source.includes('selectPanel(null)'))
check('renders full-height root', source.includes("height: '100%', minHeight: 0"))

const outer = main.component({ t: key => zh[key] ?? key })
const panel = typeof outer.type === 'function' ? outer.type(outer.props) : outer
check('panel renders', panel?.type === 'div')

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
