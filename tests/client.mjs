/**
 * Structural tests for the client half: registration, locale keys, render.
 *
 *   node tests/client.mjs
 *
 * Loads client.js against a minimal module loader and React stub, so it needs
 * neither a browser nor a running DSH.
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
  useState: value => [typeof value === 'function' ? value() : value, () => {}],
  useEffect: () => {},
  useRef: value => ({ current: value }),
  useCallback: fn => fn,
  useMemo: fn => fn(),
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
}

const api = loaded.factory(requireStub)
api.apply(ctx)

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

check('module id', loaded.id === 'dsh-browser-hub')
check('injects slots and locale', JSON.stringify(api.inject) === JSON.stringify(['slots', 'locale']))
check('registers two slots', slots.length === 2, String(slots.length))

const main = slots.find(s => s.options.name === 'main')
const nav = slots.find(s => s.options.name === 'sidebar.panellist')
check('main slot key', main?.options.key === 'browser-hub', String(main?.options.key))
check('nav slot id', nav?.options.id === 'browser-hub', String(nav?.options.id))
check('nav exposes a label function', typeof nav?.options.label === 'function')
check('both slots have components', typeof main?.component === 'function' && typeof nav?.component === 'function')

const zh = locales.find(l => l.ns === 'browser-hub')?.dict?.zh ?? {}
const en = locales.find(l => l.ns === 'browser-hub')?.dict?.en ?? {}
const used = [...source.matchAll(/\bt\('([^']+)'\)/g)].map(m => m[1])
check('every t() key exists in zh', used.every(k => k in zh), [...new Set(used)].filter(k => !(k in zh)).join(','))
check('every t() key exists in en', used.every(k => k in en), [...new Set(used)].filter(k => !(k in en)).join(','))
check('zh and en key sets match', JSON.stringify(Object.keys(zh).sort()) === JSON.stringify(Object.keys(en).sort()))

try {
  const outer = main.component({ sessionId: 'test', t: key => zh[key] ?? key })
  const panel = typeof outer.type === 'function' ? outer.type(outer.props) : outer
  check('panel renders', panel?.type === 'div')
  check('panel is a full-size shell', panel?.props?.className === 'bh-shell', String(panel?.props?.className))
  check('toolbar present', panel.children.some(c => c?.props?.className === 'bh-bar'))
  const wrap = panel.children.find(c => c?.props?.className === 'bh-wrap')
  check('viewport present', wrap?.children.some(c => c?.props?.className === 'bh-viewport') === true)
} catch (error) {
  check('panel renders', false, String(error?.message ?? error))
}

check('guest gets explicit pixel sizing', source.includes('syncBounds') && source.includes('getBoundingClientRect'))
check('guest resize is observed', source.includes('ResizeObserver'))
check('observer is disconnected on release', source.includes('guestObserverRef.current?.disconnect()'))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
