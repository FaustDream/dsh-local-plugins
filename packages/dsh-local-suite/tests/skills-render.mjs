/**
 * Render smoke tests for the skills-manager feature in client.js.
 *
 * Mounts the real `plugins.tab` render callback for `local-suite-skills` and
 * walks its component tree with a mock React hook dispatcher. Catches runtime
 * ReferenceError / undefined-component crashes that string-based structural
 * checks miss (for example a helper trapped inside another feature's scope).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')

let loaded = null
globalThis.window = {
  __ModuleLoader__: { load: module => { loaded = module } },
  addEventListener() {},
  removeEventListener() {},
  location: { origin: 'http://localhost', href: 'http://localhost/' },
}
globalThis.document = {
  createElement: () => ({
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild() {},
    remove() {},
    setAttribute() {},
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
  }),
  head: { appendChild() {} },
  body: { appendChild() {}, style: {} },
  documentElement: { style: {} },
  addEventListener() {},
  removeEventListener() {},
  querySelector: () => null,
  querySelectorAll: () => [],
}
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  json: async () => ({ skills: [], roots: [], rootInfo: [], projects: [], complete: true }),
})

new Function('window', source)(globalThis.window)
if (loaded === null) throw new Error('client.js did not call __ModuleLoader__.load')

// --- Minimal hook-aware React mock -----------------------------------------
let currentHooks = null
function createReactMock() {
  class Component {
    constructor(props) {
      this.props = props || {}
      this.state = this.constructor.getDerivedStateFromError ? this.state || {} : {}
    }
    setState(patch) {
      const next = typeof patch === 'function' ? patch(this.state) : patch
      this.state = { ...this.state, ...next }
      if (this.__rerender) this.__rerender()
    }
  }
  const React = {
    Component,
    PureComponent: Component,
    Fragment: Symbol.for('react.fragment'),
    createElement(type, props, ...children) {
      const flat = children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false)
      return { type, props: { ...(props || {}), children: flat } }
    },
    useState(init) {
      const { hooks, stateOverrides, compName } = currentHooks
      const idx = hooks.index++
      if (!hooks.slots[idx]) {
        let value = typeof init === 'function' ? init() : init
        if (compName === 'SkillsTab' && Object.prototype.hasOwnProperty.call(stateOverrides, idx)) {
          value = stateOverrides[idx]
        }
        const setValue = (next) => { hooks.slots[idx].value = typeof next === 'function' ? next(hooks.slots[idx].value) : next }
        hooks.slots[idx] = { value, setValue }
      } else if (compName === 'SkillsTab' && Object.prototype.hasOwnProperty.call(stateOverrides, idx)) {
        hooks.slots[idx].value = stateOverrides[idx]
      }
      const slot = hooks.slots[idx]
      return [slot.value, slot.setValue]
    },
    useRef(init) {
      const { hooks } = currentHooks
      const idx = hooks.index++
      if (!hooks.slots[idx]) hooks.slots[idx] = { current: init }
      return hooks.slots[idx]
    },
    useMemo(fn) { return fn() },
    useCallback(fn) { return fn },
    useEffect() {},
    useLayoutEffect() {},
    useSyncExternalStore(_sub, getSnapshot) { return typeof getSnapshot === 'function' ? getSnapshot() : undefined },
  }
  return React
}

function makeRequire(React) {
  return (id) => {
    if (id === 'react') return React
    if (id === 'react-dom') return { createPortal: node => node }
    return {}
  }
}

// Mount the root bundle and capture child plugins without running them all.
const React = createReactMock()
const requireStub = makeRequire(React)
const rootApi = loaded.factory(requireStub)
const childPlugins = []
rootApi.apply({
  plugin(plugin) { childPlugins.push(plugin); return Promise.resolve() },
  effect: fn => fn(),
})

const slotsRegistered = new Map()
const noop = () => {}
const childCtx = {
  effect: fn => fn(),
  locale: { register: () => noop, bind: () => (key, vars) => (vars && vars.name ? `${key}:${vars.name}` : key) },
  slots: {
    inject: (_name, fn) => fn(),
    register: (opts, renderFn) => {
      if (opts && opts.id) slotsRegistered.set(opts.id, { opts, renderFn })
      return noop
    },
    subscribe: () => noop,
    get: () => [],
  },
  sidebarRight: { openTab: noop },
  on: noop,
}
for (const plugin of childPlugins) {
  if (plugin && Array.isArray(plugin.inject) && plugin.inject.includes('sidebarRight') && typeof plugin.apply === 'function') {
    try { plugin.apply(childCtx) } catch { /* other sidebarRight consumers may need extra services */ }
  }
}

const entry = slotsRegistered.get('local-suite-skills')
const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)
check('local-suite-skills tab is registered', Boolean(entry && typeof entry.renderFn === 'function'))

function collectDom(node, stateOverrides, stats = { hosts: 0, cards: 0, dialogs: 0, root: false }, seen = new Set()) {
  if (node === null || node === undefined || typeof node !== 'object') return stats
  if (Array.isArray(node)) {
    for (const child of node) collectDom(child, stateOverrides, stats, seen)
    return stats
  }
  const { type, props } = node
  if (typeof type === 'function') {
    if (seen.has(type)) return stats
    seen.add(type)
    let rendered
    const prev = currentHooks
    currentHooks = { hooks: { index: 0, slots: [] }, stateOverrides, compName: type.name || 'Anonymous' }
    try {
      if (type.prototype && typeof type.prototype.render === 'function') {
        const inst = new type(props || {})
        rendered = inst.render()
      } else {
        rendered = type(props || {})
      }
    } finally { currentHooks = prev }
    seen.delete(type)
    return collectDom(rendered, stateOverrides, stats, seen)
  }
  stats.hosts += 1
  if (props && Object.prototype.hasOwnProperty.call(props, 'data-local-suite-skills-tab')) stats.root = true
  if (type === 'article' && props && props.className === 'lsk-card') stats.cards += 1
  if (props && props.role === 'dialog') stats.dialogs += 1
  const children = props && props.children
  if (Array.isArray(children)) {
    for (const child of children) collectDom(child, stateOverrides, stats, seen)
  } else if (children && typeof children === 'object') {
    collectDom(children, stateOverrides, stats, seen)
  }
  return stats
}

if (entry) {
  // Keep useEffect callbacks from running async fetch loops: they are no-ops above.
  const sampleSkill = {
    name: 'demo-skill', description: 'Demo skill', path: 'C:/skills/demo-skill/SKILL.md',
    scope: 'project', current: true, source: 'local', sourceLabel: 'Local',
    modelInvocable: true, userInvocable: true, editable: true, version: 1, issues: [],
  }
  const scenarios = [
    ['default loading state', {}, s => s.root && s.hosts > 30],
    ['loaded skill cards', { 0: [sampleSkill], 1: false, 16: '2026-12-25', 18: [{ path: 'C:/skills', scope: 'global', editable: true }], 25: new Set([sampleSkill.path]) }, s => s.cards === 1],
    ['filters and add menu open', { 26: true, 28: true }, s => s.root && s.hosts > 30],
    ['market view with rows', { 27: 'market', 32: [{ key: 'dev', label: 'Dev' }], 33: [{ id: 'm1', name: 'm-skill', description: 'M', source: 'curated', rawUrl: 'https://example.com/SKILL.md', installs: 1200 }] }, s => s.cards === 1],
    ['detail and all modals open', {
      9: { skill: sampleSkill, content: 'body', original: 'body', version: 1, tags: 'a', tagsOriginal: 'a', note: 'n', noteOriginal: '' },
      10: true, 14: 'notice', 22: { path: sampleSkill.path, backupPath: 'b' },
      23: { name: sampleSkill.name, path: sampleSkill.path },
      38: true, 44: { name: 'm-skill', rawUrl: 'https://example.com/SKILL.md', loading: false, content: 'hi' },
      45: { name: 'm-skill', rawUrl: 'https://example.com/SKILL.md' },
    }, s => s.dialogs === 6],
  ]
  for (const [label, overrides, verify] of scenarios) {
    try {
      const tree = entry.renderFn({})
      const stats = collectDom(tree, overrides)
      const ok = verify(stats)
      check(`skills tab renders without throwing: ${label}`, ok, JSON.stringify(stats))
    } catch (error) {
      check(`skills tab renders without throwing: ${label}`, false, error && error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : String(error))
    }
  }

  // Error boundary fallback renders an alert instead of a blank panel.
  try {
    const boundaryTree = entry.renderFn({})
    const boundaryEl = boundaryTree
    const alertTree = (() => {
      const inst = new boundaryEl.type(boundaryEl.props)
      const derived = boundaryEl.type.getDerivedStateFromError(new Error('boom'))
      inst.state = { ...inst.state, ...derived }
      return inst.render()
    })()
    const hasAlert = Boolean(alertTree && alertTree.props && alertTree.props.role === 'alert')
    check('skills tab error boundary renders an alert fallback', hasAlert)
  } catch (error) {
    check('skills tab error boundary renders an alert fallback', false, String(error))
  }
}

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
