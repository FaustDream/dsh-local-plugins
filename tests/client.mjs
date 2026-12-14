/**
 * Structural + behavioral tests for the client half. No browser or DSH required.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')

let effects = []
let loaded = null
globalThis.window = { __ModuleLoader__: { load: module => { loaded = module } } }
let fullscreen = false
let openRightbar = ''
globalThis.document = {
  body: {},
  activeElement: {},
  querySelectorAll: () => [{ getAttribute: () => '全屏', title: '全屏', click: () => { fullscreen = true } }],
}
globalThis.localStorage = { getItem: () => '' }

const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  useEffect: fn => { effects.push(fn); return () => {} },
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
let mounted = false
const calls = []
let tabs = []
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
  layout: {
    openRightbar: (track, full) => { openRightbar = `${track},${full}`; calls.push(['openRightbar', track, full]) },
    selectPanel: id => { calls.push(['selectPanel', id]); mounted = id === null },
  },
  sidebarRight: {
    openTabIn: (session, kind, options) => {
      calls.push(['openTabIn', session, kind, options.params.url])
      tabs = [{ id: 'tab1', kind: 'browser' }]
    },
    tabsIn: session => { calls.push(['tabsIn', session]); return tabs },
    isExpanded: () => false,
    toggleExpanded: () => calls.push(['toggleExpanded']),
    focus: id => calls.push(['focus', id]),
    commandTarget: () => mounted && tabs.length > 0
      ? { sessionId: 's1', paneId: 'p1', tabId: 'tab1' }
      : undefined,
    mountedSurface: () => ({ layout: { mode: fullscreen ? 'fullscreen' : 'push' } }),
    isTargetCurrent: () => true,
    toggleFullscreen: target => { calls.push(['toggleFullscreen', target.tabId]); fullscreen = true },
  },
  uiSession: { adapter: { current: { getSnapshot: () => ({ key: 's1' }) } } },
  sessions: { list: { getSnapshot: () => ({ byId: { s1: { id: 's1', retainedBy: { mainView: 1 } } } }) } },
}
const api = loaded.factory(requireStub)
api.apply(ctx)

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

check('module id', loaded.id === 'dsh-browser-hub')
check('injects required services', ['layout', 'sidebarRight', 'uiSession', 'sessions'].every(k => api.inject.includes(k)))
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
check('uses uiSession for the session id', source.includes('ctx.uiSession?.adapter?.current?.getSnapshot?.().key'))
check('opens built-in browser tab before leaving panel', source.indexOf("openTabIn(sessionId, 'browser'") < source.indexOf('layout.selectPanel(null)'))
check('does not create a DOM webview', !source.includes("createElement('webview')"))

const outer = main.component({ t: key => zh[key] ?? key })
const panel = typeof outer.type === 'function' ? outer.type(outer.props) : outer
check('panel renders', panel?.type === 'div')
for (const effect of effects) effect()

const deadline = Date.now() + 3000
while (!calls.some(([name]) => name === 'toggleFullscreen') && Date.now() < deadline) {
  await new Promise(resolve => setTimeout(resolve, 20))
}
check('opens the built-in browser with homepage', calls.some(([name, session, kind, url]) => name === 'openTabIn' && session === 's1' && kind === 'browser' && url === 'https://www.google.com/'))
check('returns to Conversation before revealing', calls.some(([name, id]) => name === 'selectPanel' && id === null))
check('makes rightbar fullscreen', fullscreen)
check('opens frame rightbar fullscreen', openRightbar === 'true,true')
check('focuses the browser tab', calls.some(([name, id]) => name === 'focus' && id === 'tab1'))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
