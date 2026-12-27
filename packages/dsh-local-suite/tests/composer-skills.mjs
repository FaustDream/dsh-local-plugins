/**
 * Render/interaction tests for the composer skill picker in client.js.
 *
 * Mounts the real `conversation.input.right` entry (`local-suite-composer-skills`)
 * with a hook-aware React mock and verifies that multi-select writes `/name`
 * tokens into the composer through `inputActions`.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')

const sampleSkills = [
  { name: 'office', description: 'Office documents', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/office/SKILL.md' },
  { name: 'refactoring-ui', description: 'UI diagnosis', scope: 'project', current: true, userInvocable: true, modelInvocable: true, path: 'C:/w/.dsh/skills/refactoring-ui/SKILL.md' },
  { name: 'hidden-skill', description: 'User-only', scope: 'global', current: false, userInvocable: false, modelInvocable: false, path: '' },
]

let loaded = null
globalThis.window = {
  __ModuleLoader__: { load: module => { loaded = module } },
  addEventListener() {},
  removeEventListener() {},
  location: { origin: 'http://localhost', href: 'http://localhost/' },
  innerWidth: 1280,
  innerHeight: 800,
}
globalThis.document = {
  createElement: () => ({
    style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    appendChild() {}, remove() {}, setAttribute() {},
    addEventListener() {}, removeEventListener() {},
    querySelector: () => null, querySelectorAll: () => [],
  }),
  head: { appendChild() {} },
  body: { appendChild() {}, style: {} },
  documentElement: { style: {} },
  addEventListener(name, fn) { (documentListeners[name] ||= []).push(fn) },
  removeEventListener(name, fn) {
    const list = documentListeners[name]
    if (list) documentListeners[name] = list.filter(item => item !== fn)
  },
  querySelector: () => null, querySelectorAll: () => [],
}
const documentListeners = Object.create(null)
const localStorageMap = new Map()
globalThis.localStorage = {
  getItem: key => localStorageMap.has(key) ? localStorageMap.get(key) : null,
  setItem: (key, value) => localStorageMap.set(key, String(value)),
  removeItem: key => localStorageMap.delete(key),
}
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  json: async () => ({ skills: sampleSkills, complete: true, roots: [], rootInfo: [], projects: [] }),
})

new Function('window', source)(globalThis.window)
if (loaded === null) throw new Error('client.js did not call __ModuleLoader__.load')

// --- Minimal hook-aware React mock -----------------------------------------
let hooks = null
function createReactMock() {
  class Component {
    constructor(props) { this.props = props || {} }
    setState(patch) {
      const next = typeof patch === 'function' ? patch(this.state) : patch
      this.state = { ...this.state, ...next }
    }
  }
  return {
    Component,
    PureComponent: Component,
    Fragment: Symbol.for('react.fragment'),
    createElement(type, props, ...children) {
      const flat = children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false)
      return { type, props: { ...(props || {}), children: flat } }
    },
    useState(init) {
      const idx = hooks.index++
      if (!hooks.slots[idx]) {
        const value = typeof init === 'function' ? init() : init
        hooks.slots[idx] = { value, rerender: hooks.rerender }
      }
      const slot = hooks.slots[idx]
      return [slot.value, (next) => {
        slot.value = typeof next === 'function' ? next(slot.value) : next
        slot.rerender()
      }]
    },
    useRef(init) {
      const idx = hooks.index++
      if (!hooks.slots[idx]) hooks.slots[idx] = { current: init }
      return hooks.slots[idx]
    },
    useMemo(fn) { return fn() },
    useCallback(fn) { return fn },
    useEffect(fn, deps) {
      const idx = hooks.index++
      const prev = hooks.slots[idx]
      const changed = !prev || !deps || deps.some((dep, i) => !Object.is(dep, prev.deps?.[i]))
      hooks.slots[idx] = { deps, cleanup: prev?.cleanup }
      if (changed) {
        try { prev?.cleanup?.() } catch {}
        hooks.effects.push({ idx, fn })
      }
    },
    useLayoutEffect() {},
    useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
  }
}

const React = createReactMock()
const requireStub = id => id === 'react' ? React
  : id === 'react-dom' ? { createPortal: node => node }
    : {}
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
  locale: { register: () => noop, bind: () => (key, vars) => (vars && vars.count !== undefined ? `${key}:${vars.count}` : key) },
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

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)
const entry = slotsRegistered.get('local-suite-composer-skills')
check('composer skill picker is registered in conversation.input.right', Boolean(
  entry && entry.opts.name === 'conversation.input.right' && typeof entry.renderFn === 'function',
))

function flatten(node) {
  if (node === null || node === undefined || typeof node !== 'object') return []
  if (Array.isArray(node)) return node.flatMap(flatten)
  if (typeof node.type === 'function') {
    const prev = hooks
    const nested = prev !== null
    if (nested) hooks = { index: 0, slots: [], effects: [], rerender: () => {} }
    let rendered
    try {
      rendered = node.type.prototype && typeof node.type.prototype.render === 'function'
        ? new node.type(node.props).render()
        : node.type(node.props)
    } finally { if (nested) hooks = prev }
    return flatten(rendered)
  }
  return [node]
}

function findNodes(nodes, predicate, found = []) {
  for (const node of nodes) {
    if (predicate(node)) found.push(node)
    if (node.props && Array.isArray(node.props.children)) findNodes(node.props.children, predicate, found)
  }
  return found
}

function mountPicker(props) {
  const state = { slots: [], cleanup: [], props }
  let tree = []
  function renderOnce() {
    const pending = []
    hooks = {
      index: 0, slots: state.slots, effects: pending,
      rerender: () => { tree = renderOnce() },
    }
    let out
    try {
      out = entry.renderFn(state.props)
      if (out && typeof out.type === 'function') out = out.type(out.props)
      tree = flatten(out)
    } finally { hooks = null }
    for (const effect of pending) {
      const dispose = effect.fn()
      if (typeof dispose === 'function') {
        const slot = state.slots[effect.idx]
        if (slot) slot.cleanup = dispose
      }
    }
    return tree
  }
  renderOnce()
  return {
    get tree() { return tree },
    setProps(next) { state.props = next; renderOnce() },
    rerender: renderOnce,
  }
}

// Fake composer input state (mutable, mirroring Lexical setDraft/insertText).
let draft = ''
let draftRev = 0
let lastInsert = null
let lastSetDraft = null
const applied = []
let mounted = null
const inputActions = {
  captureInsertion: () => ({ start: draft.length, end: draft.length, draftRev }),
  insertText: (text, span) => {
    lastInsert = { text, span }
    if (span.draftRev !== draftRev) return false
    draft = draft.slice(0, span.start) + text + draft.slice(span.end)
    draftRev += 1
    applied.push({ verb: 'insertText', text, start: span.start, end: span.end })
    mounted?.rerender()
    return true
  },
  setDraft: (text) => {
    lastSetDraft = text
    draft = text
    draftRev += 1
    applied.push({ verb: 'setDraft', text })
    mounted?.rerender()
  },
}
const useInput = selector => selector({ draft, draftRev, phase: 'plain', attachmentIds: [] })

const waitTick = () => new Promise(resolve => setTimeout(resolve, 0))

if (entry) {
  mounted = mountPicker({ useInput, inputActions })
  const trigger = () => findNodes(mounted.tree, n => n.props && n.props['data-local-suite-skill-picker-trigger'] !== undefined)[0]
  check('trigger icon renders with aria-label', Boolean(trigger() && trigger().props['aria-expanded'] === 'false'))

  trigger().props.onClick({ currentTarget: { getBoundingClientRect: () => ({ right: 1200, top: 900 }) } })
  await waitTick()
  const rows = () => findNodes(mounted.tree, n => n.props && n.props.role === 'checkbox')
  check('open panel lists user-invocable skills from /api/local-suite/skills', rows().length === 2, `rows=${rows().length}`)
  check('uninvocable skills are excluded', !rows().some(n => n.props['data-skill-name'] === 'hidden-skill'))

  // Multi-select two skills in a row without closing the panel.
  rows().find(n => n.props['data-skill-name'] === 'office').props.onClick()
  rows().find(n => n.props['data-skill-name'] === 'refactoring-ui').props.onClick()
  check('multi-select writes both /name tokens into draft', draft === '/office /refactoring-ui ', JSON.stringify(draft))
  check('trigger shows selected count badge', Boolean(findNodes(mounted.tree, n => n.props && n.props.className === 'lsk-pick-count')[0]))
  check('panel stays open between selections', Boolean(findNodes(mounted.tree, n => n.props && n.props['data-local-suite-skill-picker'] === 'panel')[0]))

  // Deselect one skill, keeping the other.
  rows().find(n => n.props['data-skill-name'] === 'office').props.onClick()
  check('unchecking removes only that /name token', draft === '/refactoring-ui ', JSON.stringify(draft))
  check('deselection uses revision-guarded insertText', applied.at(-1)?.verb === 'insertText' && applied.at(-1)?.text === '', JSON.stringify(applied.at(-1)))

  // Clear all selected skills.
  const clearBtn = findNodes(mounted.tree, n => n.type === 'button' && n.props.className === 'lsk-pick-mini'
    && Array.isArray(n.props.children) && n.props.children[0] === 'pickerClear')[0]
  check('clear button appears when a skill is selected', Boolean(clearBtn))
  if (clearBtn) {
    clearBtn.props.onClick()
    check('clear removes all selected tokens', draft === '', JSON.stringify(draft))
  }

  // Draft edits from the composer are reflected in selection.
  draft = '/office write docs'
  draftRev += 1
  mounted.rerender()
  check('selection follows draft edits', rows().find(n => n.props['data-skill-name'] === 'office')?.props['aria-checked'] === 'true')

  // Esc closes the popover.
  const escHandlers = documentListeners.keydown || []
  escHandlers.at(-1)?.({ key: 'Escape', preventDefault() {}, stopPropagation() {} })
  check('Escape closes the popover', trigger().props['aria-expanded'] === 'false')

  // Reference chips use whole-draft writes to avoid clipboard/detect offset mismatch.
  draft = 'see @file'
  draftRev += 1
  const chipInput = selector => selector({ draft, draftRev, phase: 'plain', occurrences: [{ occurrenceId: 'c1' }] })
  mounted.setProps({ useInput: chipInput, inputActions })
  trigger().props.onClick({ currentTarget: { getBoundingClientRect: () => ({ right: 1200, top: 900 }) } })
  await waitTick()
  rows().find(n => n.props['data-skill-name'] === 'office').props.onClick()
  check('chip drafts fall back to setDraft with appended token', draft === 'see @file /office ' && lastSetDraft === 'see @file /office ', JSON.stringify(draft))
}

// Settings toggle and locale coverage.
check('composer picker has zh/en locale strings', source.includes("composerEnabled: '会话框显示技能选择器'") && source.includes("composerEnabled: 'Show skill picker in the composer'"))
check('composer picker has a settings toggle', source.includes("setting: 'composerEnabled'") && source.includes('composerEnabled: value.composerEnabled !== false'))

// Disabling the setting in a fresh module load hides the composer slot.
localStorageMap.set('dsh-local-suite:skills:v1', JSON.stringify({ composerEnabled: false }))
loaded = null
new Function('window', source)(globalThis.window)
const disabledPlugins = []
loaded.factory(requireStub).apply({
  plugin(plugin) { disabledPlugins.push(plugin); return Promise.resolve() },
  effect: fn => fn(),
})
const disabledSlots = new Map()
const disabledCtx = {
  ...childCtx,
  slots: {
    ...childCtx.slots,
    register: (opts, renderFn) => {
      if (opts && opts.id) disabledSlots.set(opts.id, renderFn)
      return noop
    },
  },
}
for (const plugin of disabledPlugins) {
  if (plugin && Array.isArray(plugin.inject) && plugin.inject.includes('sidebarRight') && typeof plugin.apply === 'function') {
    try { plugin.apply(disabledCtx) } catch {}
  }
}
check('composer picker is hidden when composerEnabled is false', !disabledSlots.has('local-suite-composer-skills'))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
