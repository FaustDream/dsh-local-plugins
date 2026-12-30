/**
 * 技能管理子包 client.js 的渲染冒烟测试。
 *
 * 挂载 `local-suite-skills` 真实的 `plugins.tab` 渲染回调，用轻量 React hook
 * 调度器遍历组件树，捕获纯字符串结构断言漏掉的运行时 ReferenceError /
 * 未定义组件崩溃（例如辅助函数被关在别的特征作用域内）。
 */
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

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

// --- 轻量 React hook 调度器 ------------------------------------------------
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

// 两阶段加载：先由主包建立共享 hub，再挂载技能子包。
const { hub } = loadCore()
const { loaded, mounted } = loadFeatureMounted('dsh-local-suite-skills', hub)
Object.assign(globalThis.window, {
  addEventListener() {},
  removeEventListener() {},
  location: { origin: 'http://localhost', href: 'http://localhost/' },
  localStorage: globalThis.localStorage,
})
const featureSignature = plugin => typeof plugin?.apply === 'function'
  && plugin.apply.toString().includes('skills: plugins tab')
const mountedFeature = mounted.find(featureSignature)
if (!mountedFeature) throw new Error('skills-manager 特征未挂载到 dsh-local-suite-skills')

// 用 hook 感知的 React 重新取得子包特征，以便遍历真实的组件树。
const React = createReactMock()
const requireWithReact = id => id === 'dsh-local-suite-hub' ? hub
  : id === 'react' ? React
    : id === 'react-dom' ? { createPortal: node => node }
      : {}
const childPlugins = []
loaded.factory(requireWithReact).apply({
  plugin(plugin) { childPlugins.push(plugin); return Promise.resolve() },
  effect: fn => fn(),
})
const feature = childPlugins.find(featureSignature)
if (!feature) throw new Error('skills-manager 特征未挂载')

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
feature.apply(childCtx)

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
