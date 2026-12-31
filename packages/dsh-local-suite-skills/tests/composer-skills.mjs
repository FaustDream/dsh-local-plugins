/**
 * 技能管理子包 client.js 中会话框技能选择器的渲染与交互测试。
 *
 * 挂载 `conversation.input.right` 真实入口（`local-suite-composer-skills`），
 * 用 hook 感知的 React 验证多选时经 `inputActions` 向会话框写入 `/name` 令牌。
 */
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

const sampleSkills = [
  { name: 'office', description: 'Office documents', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/office/SKILL.md' },
  { name: 'refactoring-ui', description: 'UI diagnosis', scope: 'project', current: true, userInvocable: true, modelInvocable: true, path: 'C:/w/.dsh/skills/refactoring-ui/SKILL.md' },
  { name: 'hidden-skill', description: 'User-only', scope: 'global', current: false, userInvocable: false, modelInvocable: false, path: '' },
]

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
const connectorListState = {
  available: true,
  revision: 'rev-1',
  customAvailable: true,
  custom: [
    { id: 'mcp-fs', name: 'fastsh', state: 'off', transport: 'stdio', editable: true, inherited: false },
    { id: 'mcp-gh', name: 'github', state: 'on', transport: 'streamable-http', editable: true, inherited: false },
    { id: 'mcp-lock', name: 'locked', state: 'off', editable: false, inherited: true },
  ],
}
const fetchCalls = []
const toggledConnectors = []
let failNextToggle = null
let skillsPayload = { skills: sampleSkills, complete: true, roots: [], rootInfo: [], projects: [] }
globalThis.fetch = async (url, options = {}) => {
  const path = String(url)
  const method = String(options.method || 'GET').toUpperCase()
  fetchCalls.push({ path, method, body: options.body })
  if (path.startsWith('/api/local-suite/skills')) {
    return { ok: true, status: 200, json: async () => skillsPayload }
  }
  if (path.startsWith('/api/local-suite/connectors')) {
    return { ok: true, status: 200, json: async () => connectorListState }
  }
  if (path.startsWith('/api/local-suite/connector-toggle')) {
    const body = JSON.parse(options.body)
    toggledConnectors.push(body)
    if (failNextToggle) {
      const failure = failNextToggle
      failNextToggle = null
      return { ok: false, status: failure.status || 409, json: async () => failure.body }
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, ...body }) }
  }
  return {
    ok: true,
    status: 200,
    json: async () => skillsPayload,
  }
}

// --- 轻量 React hook 调度器 ------------------------------------------------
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

// 两阶段加载：先由主包建立共享 hub，再挂载技能子包。
const { hub } = loadCore()
const { loaded, source, mounted: mountedPlugins } = loadFeatureMounted('dsh-local-suite-skills', hub)
Object.assign(globalThis.window, {
  addEventListener() {},
  removeEventListener() {},
  location: { origin: 'http://localhost', href: 'http://localhost/' },
  innerWidth: 1280,
  innerHeight: 800,
  localStorage: globalThis.localStorage,
})
const featureSignature = plugin => typeof plugin?.apply === 'function'
  && plugin.apply.toString().includes('skills: composer picker')
if (!mountedPlugins.find(featureSignature)) throw new Error('skills-manager 特征未挂载到 dsh-local-suite-skills')

// 用 hook 感知的 React 重新取得子包特征，以便渲染并驱动选择器交互。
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
feature.apply(childCtx)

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

  // Panel follows the composer card instead of hardcoded viewport corner.
  check('picker panel declares composer anchoring', findNodes(mounted.tree, n => n.props && n.props['data-anchor'] === 'composer').length === 1)
  check('picker CSS removed fixed bottom-right placement', !source.includes('position: fixed; right: 24px; bottom: 72px'))
  const posFnStart = source.indexOf('function computePickerAnchorPosition(')
  const posFnEnd = source.indexOf('\n    }\n', posFnStart)
  const computePickerAnchorPosition = new Function(`return (${source.slice(posFnStart, posFnEnd + 6)})`)()
  const posAbove = computePickerAnchorPosition({ left: 100, right: 800, top: 500, bottom: 616, width: 700 }, 320, 1280, 800)
  check('panel anchors above composer card aligned to left', posAbove.top === 500 - 320 - 8 && posAbove.left === 100 && posAbove.width === 440, JSON.stringify(posAbove))
  const posFlip = computePickerAnchorPosition({ left: 40, right: 740, top: 20, bottom: 136, width: 700 }, 320, 1280, 800)
  check('panel flips below composer when space above is tight', posFlip.top === 136 + 8, JSON.stringify(posFlip))
  const posClamp = computePickerAnchorPosition({ left: -200, right: 200, top: 100, bottom: 216, width: 400 }, 600, 640, 360)
  check('panel position stays inside narrow viewport', posClamp.left >= 8 && posClamp.left + posClamp.width <= 632 && posClamp.top >= 8 && posClamp.top + posClamp.maxHeight <= 352, JSON.stringify(posClamp))
  const posCompact = computePickerAnchorPosition({ left: 32, right: 744, top: 251, bottom: 367, width: 712 }, 363, 778, 491)
  check('panel shrinks into side space instead of covering composer', posCompact.top + posCompact.maxHeight <= 243, JSON.stringify(posCompact))

  // Native `slash/input-insert-text` bridge produces blue TextRefNodes like DSH's own `/` menu.
  let nativeDraft = 'see @file ' // detectText coordinates; chips coexist
  let nativeRev = 7
  const bailCalls = []
  let nativeSetDraftCount = 0
  const blueTokens = new Set()
  const fakeScoped = {
    bail: (ctxArg, event, payload) => {
      if (event !== 'slash/input-insert-text') return false
      const { text, span } = payload
      if (span.draftRev !== nativeRev) return false
      bailCalls.push({ event, text, start: span.start, end: span.end })
      nativeDraft = nativeDraft.slice(0, span.start) + text + nativeDraft.slice(span.end)
      nativeRev += 1
      draft = nativeDraft
      draftRev = nativeRev
      // Mirror native node-transform: every standalone `/name` becomes a blue TextRefNode.
      blueTokens.clear()
      for (const m of nativeDraft.matchAll(/(^|\s)(\/[a-z0-9-]+)(?=\s|$)/g)) blueTokens.add(m[2].slice(1))
      mounted?.rerender()
      return true
    },
  }
  const fakeSessions = { scope: id => (id === 'sess-blue' ? fakeScoped : null) }
  const fakeRootCtx = { get: name => (name === 'sessions' ? fakeSessions : null) }
  draft = nativeDraft
  draftRev = nativeRev
  const chipBridgeInput = selector => selector({ draft, draftRev, phase: 'plain', occurrences: [{ occurrenceId: 'chip-1' }] })
  const nativeActions = {
    ...inputActions,
    captureInsertion: () => ({ start: nativeDraft.length, end: nativeDraft.length, draftRev: nativeRev }),
    setDraft: (text) => {
      nativeSetDraftCount += 1
      draft = text
    },
  }
  childCtx.get = fakeRootCtx.get
  mounted.setProps({
    useInput: chipBridgeInput,
    useProjection: selector => selector({ detectText: nativeDraft }),
    inputActions: nativeActions,
    sessionId: 'sess-blue',
  })
  if (trigger().props['aria-expanded'] !== 'true') {
    trigger().props.onClick({ currentTarget: { getBoundingClientRect: () => ({ right: 700, top: 500 }) } })
    await waitTick()
  }
  const officeRow = () => rows().find(n => n.props['data-skill-name'] === 'office')
  const refactorRow = () => rows().find(n => n.props['data-skill-name'] === 'refactoring-ui')
  officeRow().props.onClick()
  refactorRow().props.onClick()
  check('native bridge selects multiple skills via slash/input-insert-text',
    nativeDraft === 'see @file /office /refactoring-ui ' && bailCalls.length === 2 && nativeSetDraftCount === 0,
    JSON.stringify({ nativeDraft, calls: bailCalls, nativeSetDraftCount }))
  check('native bridge selection marks all selected skills blue',
    blueTokens.has('office') && blueTokens.has('refactoring-ui') && officeRow().props['aria-checked'] === 'true' && refactorRow().props['aria-checked'] === 'true')
  officeRow().props.onClick()
  check('native bridge deselects one skill without touching chips or setDraft',
    nativeDraft === 'see @file /refactoring-ui ' && bailCalls.at(-1)?.text === '' && blueTokens.has('refactoring-ui') && !blueTokens.has('office') && nativeSetDraftCount === 0,
    JSON.stringify({ nativeDraft, lastCall: bailCalls.at(-1) }))
  officeRow().props.onClick()
  mounted.rerender()
  const clearAllBtn = findNodes(mounted.tree, n => n.type === 'button' && n.props.className === 'lsk-pick-mini'
    && Array.isArray(n.props.children) && n.props.children[0] === 'pickerClear')[0]
  if (clearAllBtn) clearAllBtn.props.onClick()
  check('native bridge clearSelected removes all skill tokens with blue chips preserved',
    nativeDraft.trim() === 'see @file' && !nativeDraft.includes('/office') && !nativeDraft.includes('/refactoring-ui') && nativeSetDraftCount === 0,
    JSON.stringify({ nativeDraft, nativeSetDraftCount }))

  // ---- merged 「连接」 tab: custom MCP servers only ----
  if (trigger().props['aria-expanded'] !== 'true') {
    trigger().props.onClick({ currentTarget: { getBoundingClientRect: () => ({ right: 700, top: 500 }) } })
    await waitTick()
  }
  const tabs = () => findNodes(mounted.tree, n => n.props && n.props['data-picker-tab'] !== undefined && n.type === 'button')
  check('picker shows skills / experts / connections tabs', tabs().length === 3
    && tabs()[0].props['data-picker-tab'] === 'skills'
    && tabs()[1].props['data-picker-tab'] === 'experts'
    && tabs()[2].props['data-picker-tab'] === 'connections')
  check('trigger label covers skills and connections', source.includes("pickerTitle: '选择技能与连接'")
    && source.includes("pickerTitle: 'Choose skills & connections'"))
  tabs().find(n => n.props['data-picker-tab'] === 'connections').props.onClick()
  await waitTick()
  await waitTick()
  check('connections tab requests the host connector list',
    fetchCalls.some(call => call.path === '/api/local-suite/connectors' && call.method === 'GET'))
  const connRow = id => findNodes(mounted.tree, n => n.props && n.props['data-connector-id'] === id)[0]
  const connSwitch = id => findNodes(connRow(id).props.children, n => n.props && n.props['data-connector-switch'] !== undefined)[0]
  const connPick = id => {
    const row = connRow(id)
    return row ? findNodes(row.props.children, n => n.props && n.props['data-connector-pick'] !== undefined)[0] : undefined
  }
  const connHide = id => {
    const row = connRow(id)
    return row ? findNodes(row.props.children, n => n.props && n.props['data-connector-hide'] !== undefined)[0] : undefined
  }
  const hiddenToggle = () => findNodes(mounted.tree, n => n.props && n.props['data-connector-hidden-toggle'] !== undefined)[0]
  const connMove = id => {
    const row = connRow(id)
    return row ? findNodes(row.props.children, n => n.props && n.props['data-connector-move'] === id)[0] : undefined
  }
  const connIds = () => findNodes(mounted.tree, n => n.props && n.props['data-connector-id'] !== undefined).map(n => n.props['data-connector-id'])
  check('connections tab renders only custom MCP rows',
    !connRow('feishu') && !connRow('linear')
    && Boolean(connRow('mcp-fs') && connRow('mcp-gh') && connRow('mcp-lock')),
    JSON.stringify(findNodes(mounted.tree, n => n.props && n.props['data-connector-id']).map(n => n.props['data-connector-id'])))
  check('connections tab shows the custom MCP section only',
    JSON.stringify(mounted.tree).includes('connectorCustom')
    && !JSON.stringify(mounted.tree).includes('connectorOfficial'))
  check('custom rows expose transport and editable state',
    connRow('mcp-fs').props['data-connector-state'] === 'off'
    && JSON.stringify(connRow('mcp-fs').props.children).includes('stdio')
    && JSON.stringify(connRow('mcp-gh').props.children).includes('HTTP'))
  check('non-editable server cannot be switched while editable server can',
    connSwitch('mcp-lock').props.disabled === true && connSwitch('mcp-gh').props.disabled === false)

  // Selecting an enabled MCP writes an explicit call request into the draft.
  check('custom MCP rows expose select and hide controls; unavailable servers cannot be selected',
    Boolean(connPick('mcp-gh')) && connPick('mcp-gh').props['aria-checked'] === 'false'
    && connPick('mcp-gh').props.disabled === false && connPick('mcp-fs').props.disabled === true
    && Boolean(connHide('mcp-gh')))
  connPick('mcp-gh').props.onClick()
  await waitTick()
  check('selecting an enabled MCP writes an explicit call request',
    nativeDraft === 'see @file 【请调用MCP:github】 '
    && bailCalls.at(-1)?.text === '【请调用MCP:github】 '
    && connPick('mcp-gh').props['aria-checked'] === 'true'
    && String(connRow('mcp-gh').props.className).includes('is-selected'),
    JSON.stringify({ nativeDraft, last: bailCalls.at(-1) }))
  check('MCP tab and trigger badges count selected MCPs',
    JSON.stringify(tabs().find(n => n.props['data-picker-tab'] === 'connections').props.children).includes('lsk-pick-tab-count')
    && Number(findNodes(mounted.tree, n => n.props && n.props.className === 'lsk-pick-count')[0]?.props.children) === 1)
  connPick('mcp-gh').props.onClick()
  await waitTick()
  check('deselecting an MCP removes its call request',
    nativeDraft === 'see @file ' && connPick('mcp-gh').props['aria-checked'] === 'false',
    JSON.stringify(nativeDraft))
  connPick('mcp-gh').props.onClick()
  await waitTick()
  const clearMcpBtn = findNodes(mounted.tree, n => n.type === 'button' && n.props.className === 'lsk-pick-mini'
    && Array.isArray(n.props.children) && n.props.children[0] === 'pickerClear')[0]
  check('connections tab exposes clear when an MCP is selected', Boolean(clearMcpBtn))
  if (clearMcpBtn) clearMcpBtn.props.onClick()
  await waitTick()
  check('clear removes selected MCP call requests',
    nativeDraft === 'see @file ' && connPick('mcp-gh').props['aria-checked'] === 'false',
    JSON.stringify(nativeDraft))

  // Hiding is a display-only local preference and can be undone from the hidden list.
  connHide('mcp-gh').props.onClick()
  mounted.rerender()
  const storedHidden = JSON.parse(localStorageMap.get('dsh-local-suite:skills:v1') || '{}').hiddenMcp
  check('hiding an MCP removes its row and persists the preference',
    !connRow('mcp-gh') && Array.isArray(storedHidden) && storedHidden.includes('mcp-gh')
    && hiddenToggle()?.props['data-connector-hidden-toggle'] === 'show',
    JSON.stringify({ rows: findNodes(mounted.tree, n => n.props && n.props['data-connector-id']).length, storedHidden }))
  hiddenToggle().props.onClick()
  mounted.rerender()
  check('show hidden reveals the hidden MCP with an unhide action',
    Boolean(connRow('mcp-gh')) && String(connRow('mcp-gh').props.className).includes('is-hidden')
    && JSON.stringify(connRow('mcp-gh').props.children).includes('connectorHiddenBadge')
    && JSON.stringify(connHide('mcp-gh').props.children).includes('connectorUnhide'))
  connHide('mcp-gh').props.onClick()
  mounted.rerender()
  const storedUnhidden = JSON.parse(localStorageMap.get('dsh-local-suite:skills:v1') || '{}').hiddenMcp
  check('unhiding restores the MCP row and clears the preference',
    Boolean(connRow('mcp-gh')) && !String(connRow('mcp-gh').props.className).includes('is-hidden')
    && Array.isArray(storedUnhidden) && !storedUnhidden.includes('mcp-gh'))
  hiddenToggle().props.onClick()
  mounted.rerender()
  check('collapsing hidden items hides the hidden toolbar',
    !hiddenToggle() && findNodes(mounted.tree, n => n.props && n.props['data-connector-id']).length === 3)

  // Reordering: drag handle, keyboard arrows, and persisted local order.
  check('custom MCP rows expose a draggable move handle',
    Boolean(connMove('mcp-fs')) && connMove('mcp-fs').props.draggable === true
    && JSON.stringify(connRow('mcp-fs').props.children).includes('connectorMoveLabel'))
  check('default MCP order follows host order',
    JSON.stringify(connIds()) === JSON.stringify(['mcp-fs', 'mcp-gh', 'mcp-lock']), JSON.stringify(connIds()))
  connMove('mcp-fs').props.onKeyDown({ key: 'ArrowDown', preventDefault() {}, stopPropagation() {} })
  mounted.rerender()
  const orderAfterKey = connIds()
  const storedOrder = JSON.parse(localStorageMap.get('dsh-local-suite:skills:v1') || '{}').mcpOrder
  check('ArrowDown moves an MCP down and persists the order',
    JSON.stringify(orderAfterKey) === JSON.stringify(['mcp-gh', 'mcp-fs', 'mcp-lock'])
    && JSON.stringify(storedOrder) === JSON.stringify(['mcp-gh', 'mcp-fs', 'mcp-lock']),
    JSON.stringify({ orderAfterKey, storedOrder }))

  const dragData = { effectAllowed: '', dropEffect: '', setData() {} }
  const dropAt = { top: 100, height: 40 }
  const dragEvent = (clientY) => ({
    dataTransfer: dragData, clientY, preventDefault() {},
    currentTarget: { getBoundingClientRect: () => dropAt, contains: () => false }, relatedTarget: null,
  })
  connMove('mcp-lock').props.onDragStart({ dataTransfer: dragData, preventDefault() {} })
  mounted.rerender()
  connRow('mcp-fs').props.onDragOver(dragEvent(105))
  mounted.rerender()
  check('dragging highlights the dragged row and drop position',
    String(connRow('mcp-lock').props.className).includes('is-dragging')
    && String(connRow('mcp-fs').props.className).includes('is-drop-before'))
  connRow('mcp-fs').props.onDrop(dragEvent(105))
  mounted.rerender()
  const orderAfterDrag = connIds()
  const storedAfterDrag = JSON.parse(localStorageMap.get('dsh-local-suite:skills:v1') || '{}').mcpOrder
  check('dropping before a target reorders MCPs and persists',
    JSON.stringify(orderAfterDrag) === JSON.stringify(['mcp-gh', 'mcp-lock', 'mcp-fs'])
    && JSON.stringify(storedAfterDrag) === JSON.stringify(['mcp-gh', 'mcp-lock', 'mcp-fs'])
    && !String(connRow('mcp-lock').props.className).includes('is-dragging')
    && !String(connRow('mcp-fs').props.className).includes('is-drop'),
    JSON.stringify({ orderAfterDrag, storedAfterDrag }))
  connMove('mcp-fs').props.onKeyDown({ key: 'ArrowUp', preventDefault() {}, stopPropagation() {} })
  mounted.rerender()
  check('ArrowUp moves an MCP up',
    JSON.stringify(connIds()) === JSON.stringify(['mcp-gh', 'mcp-fs', 'mcp-lock']), JSON.stringify(connIds()))

  // stdio MCP server: enabling asks for inline confirmation first, then posts.
  const beforeStdio = toggledConnectors.length
  connSwitch('mcp-fs').props.onClick()
  await waitTick()
  check('enabling a stdio server asks for confirmation before posting',
    toggledConnectors.length === beforeStdio
    && Boolean(findNodes(mounted.tree, n => n.props && n.props['data-connector-confirm'] === 'mcp-fs')[0]))
  findNodes(mounted.tree, n => n.props && n.props['data-connector-confirm'] === 'mcp-fs')[0].props.onClick()
  await waitTick()
  check('confirmed stdio enable posts kind=server with enabled=true',
    JSON.stringify(toggledConnectors.at(-1)) === JSON.stringify({ kind: 'server', id: 'mcp-fs', enabled: true }),
    JSON.stringify(toggledConnectors.at(-1)))

  // Remote HTTP MCP server: disabling posts directly without a confirmation and drops its call request.
  connPick('mcp-gh').props.onClick()
  await waitTick()
  check('selected MCP call request is present before disabling', nativeDraft === 'see @file 【请调用MCP:github】 ')
  connSwitch('mcp-gh').props.onClick()
  await waitTick()
  await waitTick()
  check('HTTP server switch posts kind=server with enabled=false',
    JSON.stringify(toggledConnectors.at(-1)) === JSON.stringify({ kind: 'server', id: 'mcp-gh', enabled: false }))
  check('HTTP server switch needs no confirmation',
    !findNodes(mounted.tree, n => n.props && n.props['data-connector-confirm'] !== undefined && n.type === 'button').length)
  check('disabling an MCP removes its call request from the draft',
    nativeDraft === 'see @file ' && !findNodes(mounted.tree, n => n.props && n.props['data-connector-pick'] === 'mcp-gh')[0]?.props['aria-checked'].includes('true'),
    JSON.stringify(nativeDraft))

  // The picker refreshes the list after each switch.
  const listRequests = fetchCalls.filter(call => call.path === '/api/local-suite/connectors').length
  check('connector list reloads after a toggle', listRequests >= 2, `listRequests=${listRequests}`)

  // Refused toggle surfaces a host error notice.
  failNextToggle = { status: 409, body: { error: '连接列表已变化，请刷新后重试' } }
  connSwitch('mcp-gh').props.onClick()
  await waitTick()
  const errorNotice = findNodes(mounted.tree, n => n.props && typeof n.props.className === 'string'
    && n.props.className.includes('lsk-pick-notice') && n.props.className.includes('is-error'))[0]
  check('refused connector switch shows an error notice', Boolean(errorNotice)
    && String(errorNotice.props.children).includes('connectorToggleFailed'))

  // Connection search filters custom MCP rows.
  const searchInput = () => findNodes(mounted.tree, n => n.type === 'input' && n.props.type === 'search')[0]
  searchInput().props.onChange({ target: { value: 'github' } })
  mounted.rerender()
  const filteredIds = findNodes(mounted.tree, n => n.props && n.props['data-connector-id'] !== undefined).map(n => n.props['data-connector-id'])
  check('connection search filters rows', JSON.stringify(filteredIds) === JSON.stringify(['mcp-gh']), JSON.stringify(filteredIds))
  searchInput().props.onChange({ target: { value: '' } })
  mounted.rerender()
  check('clearing connection search restores all rows',
    findNodes(mounted.tree, n => n.props && n.props['data-connector-id'] !== undefined).length === 3)

  // Back to the skills tab: the previous skill list still works.
  tabs().find(n => n.props['data-picker-tab'] === 'skills').props.onClick()
  await waitTick()
  check('switching back shows skill rows again', rows().length === 2)
  delete childCtx.get
}

// ---- 专家 tab：单一专家一次载入组内技能 ----
if (entry) {
  skillsPayload = {
    ...skillsPayload,
    skills: [
      ...sampleSkills,
      { name: 'design-taste-frontend', description: '前端设计与落地页视觉实现', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/design-taste-frontend/SKILL.md' },
      { name: 'ui-ux-pro-max', description: '前端界面与交互设计规则', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/ui-ux-pro-max/SKILL.md' },
    ],
  }
  draft = ''
  draftRev += 1
  let expertNativeDraft = 'see @file '
  let expertNativeRev = 7
  const expertBailCalls = []
  let expertSetDraftCount = 0
  const expertBlueTokens = new Set()
  const expertScoped = {
    bail: (ctxArg, event, payload) => {
      if (event !== 'slash/input-insert-text') return false
      const { text, span } = payload
      if (span.draftRev !== expertNativeRev) return false
      expertBailCalls.push({ event, text, start: span.start, end: span.end })
      expertNativeDraft = expertNativeDraft.slice(0, span.start) + text + expertNativeDraft.slice(span.end)
      expertNativeRev += 1
      draft = expertNativeDraft
      draftRev = expertNativeRev
      expertBlueTokens.clear()
      for (const m of expertNativeDraft.matchAll(/(^|\s)(\/[a-z0-9-]+)(?=\s|$)/g)) expertBlueTokens.add(m[2].slice(1))
      mounted?.rerender()
      return true
    },
  }
  childCtx.get = name => (name === 'sessions' ? { scope: id => (id === 'sess-expert' ? expertScoped : null) } : null)
  const expertActions = {
    ...inputActions,
    captureInsertion: () => ({ start: expertNativeDraft.length, end: expertNativeDraft.length, draftRev: expertNativeRev }),
    setDraft: (text) => { expertSetDraftCount += 1; draft = text },
  }
  draft = expertNativeDraft
  draftRev = expertNativeRev
  mounted = mountPicker({ useInput, inputActions })
  const trigger = () => findNodes(mounted.tree, n => n.props && n.props['data-local-suite-skill-picker-trigger'] !== undefined)[0]
  trigger().props.onClick({ currentTarget: { getBoundingClientRect: () => ({ right: 700, top: 500 }) } })
  await waitTick()
  const tabs = () => findNodes(mounted.tree, n => n.props && n.props['data-picker-tab'] !== undefined && n.type === 'button')
  tabs().find(n => n.props['data-picker-tab'] === 'experts').props.onClick()
  await waitTick()
  const expertRows = () => findNodes(mounted.tree, n => n.props && n.props['data-expert-id'] !== undefined)
  check('expert tab lists only multi-skill experts', expertRows().length === 1
    && expertRows()[0].props['data-expert-id'] === 'frontend-design',
    JSON.stringify(expertRows().map(n => n.props['data-expert-id'])))
  check('expert row shows Chinese name, count and member skills',
    JSON.stringify(expertRows()[0].props.children).includes('前端设计与视觉专家')
    && JSON.stringify(expertRows()[0].props.children).includes('design-taste-frontend')
    && JSON.stringify(expertRows()[0].props.children).includes('ui-ux-pro-max'))
  check('expert selection hint is shown', JSON.stringify(mounted.tree).includes('expertHint'))

  // Native bridge path with a reference chip: all member tokens inserted in one shot without touching the chip.
  draft = expertNativeDraft
  draftRev = expertNativeRev
  const chipInput = selector => selector({ draft, draftRev, phase: 'plain', occurrences: [{ occurrenceId: 'chip-1' }] })
  mounted.setProps({
    useInput: chipInput,
    useProjection: selector => selector({ detectText: expertNativeDraft, draft, draftRev, phase: 'plain', occurrences: [{ occurrenceId: 'chip-1' }] }),
    inputActions: expertActions,
    sessionId: 'sess-expert',
  })
  if (trigger().props['aria-expanded'] !== 'true') {
    trigger().props.onClick({ currentTarget: { getBoundingClientRect: () => ({ right: 700, top: 500 }) } })
    await waitTick()
  }
  if (expertRows()[0].props['aria-checked'] !== 'false') {
    tabs().find(n => n.props['data-picker-tab'] === 'experts').props.onClick()
    await waitTick()
  }
  expertRows()[0].props.onClick()
  check('selecting an expert inserts all member /name tokens while preserving chips',
    expertNativeDraft === 'see @file /design-taste-frontend /refactoring-ui /ui-ux-pro-max '
    && expertBlueTokens.has('design-taste-frontend') && expertBlueTokens.has('ui-ux-pro-max') && expertBlueTokens.has('refactoring-ui')
    && expertSetDraftCount === 0,
    JSON.stringify({ expertNativeDraft, blueTokens: [...expertBlueTokens], expertSetDraftCount }))
  check('expert row is checked and tab shows 1 selected expert',
    expertRows()[0].props['aria-checked'] === 'true'
    && JSON.stringify(tabs().find(n => n.props['data-picker-tab'] === 'experts').props.children).includes('lsk-pick-tab-count'))
  expertRows()[0].props.onClick()
  check('clicking the active expert removes all its tokens',
    expertNativeDraft === 'see @file ' && expertBlueTokens.size === 0 && expertSetDraftCount === 0,
    JSON.stringify({ expertNativeDraft, blueTokens: [...expertBlueTokens] }))

  // Switching between two experts keeps only the newly chosen expert.
  skillsPayload = {
    ...skillsPayload,
    skills: [
      ...skillsPayload.skills,
      { name: 'dsh-doc', description: 'DSH 插件 API 与开发文档', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/dsh-doc/SKILL.md' },
      { name: 'dsh-plugin-release', description: 'DSH 插件发布流程', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/dsh-plugin-release/SKILL.md' },
    ],
  }
  const refreshBtn = () => findNodes(mounted.tree, n => n.type === 'button' && n.props['aria-label'] === 'pickerRefresh')[0]
  refreshBtn().props.onClick()
  await waitTick()
  await waitTick()
  const expertRow = id => expertRows().find(n => n.props['data-expert-id'] === id)
  expertRow('frontend-design').props.onClick()
  expertRow('dsh-plugin').props.onClick()
  check('selecting another expert replaces the previous expert tokens',
    expertNativeDraft === 'see @file /dsh-doc /dsh-plugin-release '
    && !expertBlueTokens.has('refactoring-ui') && expertBlueTokens.has('dsh-doc') && expertBlueTokens.has('dsh-plugin-release'),
    JSON.stringify({ expertNativeDraft, blueTokens: [...expertBlueTokens] }))

  // Expert mode disabled hides the expert tab.
  localStorageMap.set('dsh-local-suite:skills:v1', JSON.stringify({ expertMode: false }))
  const noExpertPlugins = []
  const noExpertLoad = loadFeatureMounted('dsh-local-suite-skills', hub)
  noExpertLoad.loaded.factory(requireWithReact).apply({
    plugin(plugin) { noExpertPlugins.push(plugin); return Promise.resolve() },
    effect: fn => fn(),
  })
  const plainFeature = noExpertPlugins.find(featureSignature)
  const plainSlots = new Map()
  plainFeature.apply({
    ...childCtx,
    slots: {
      ...childCtx.slots,
      register: (opts, renderFn) => {
        if (opts && opts.id) plainSlots.set(opts.id, renderFn)
        return noop
      },
    },
  })
  const plainMounted = { slots: [], cleanup: [], props: { useInput, inputActions } }
  const plainRenderFn = plainSlots.get('local-suite-composer-skills')
  function plainRenderOnce() {
    const pending = []
    hooks = { index: 0, slots: plainMounted.slots, effects: pending, rerender: () => { plainMounted.tree = plainRenderOnce() } }
    let out
    try {
      out = plainRenderFn(plainMounted.props)
      if (out && typeof out.type === 'function') out = out.type(out.props)
      plainMounted.tree = flatten(out)
    } finally { hooks = null }
    for (const effect of pending) {
      const dispose = effect.fn()
      if (typeof dispose === 'function') {
        const slot = plainMounted.slots[effect.idx]
        if (slot) slot.cleanup = dispose
      }
    }
    return plainMounted.tree
  }
  plainRenderOnce()
  const plainTrigger = findNodes(plainMounted.tree, n => n.props && n.props['data-local-suite-skill-picker-trigger'] !== undefined)[0]
  plainTrigger.props.onClick({ currentTarget: { getBoundingClientRect: () => ({ right: 700, top: 500 }) } })
  await waitTick()
  const plainTabs = findNodes(plainMounted.tree, n => n.props && n.props['data-picker-tab'] !== undefined && n.type === 'button')
  check('disabling expert mode hides the expert tab', plainTabs.length === 2
    && plainTabs.every(n => n.props['data-picker-tab'] !== 'experts'),
    JSON.stringify(plainTabs.map(n => n.props['data-picker-tab'])))
  delete childCtx.get
}

// Settings toggle and locale coverage.
check('composer picker has zh/en locale strings', source.includes("composerEnabled: '会话框显示技能与连接选择器'") && source.includes("composerEnabled: 'Show skills & connections picker in the composer'"))
check('composer picker has a settings toggle', source.includes("setting: 'composerEnabled'") && source.includes('composerEnabled: value.composerEnabled !== false'))

// 关闭设置后重新加载模块，会话框选择器槽位应被隐藏。
localStorageMap.set('dsh-local-suite:skills:v1', JSON.stringify({ composerEnabled: false }))
const disabledPlugins = []
const disabledLoad = loadFeatureMounted('dsh-local-suite-skills', hub)
disabledLoad.loaded.factory(requireWithReact).apply({
  plugin(plugin) { disabledPlugins.push(plugin); return Promise.resolve() },
  effect: fn => fn(),
})
const disabledFeature = disabledPlugins.find(featureSignature)
if (!disabledFeature) throw new Error('skills-manager 特征未挂载（关闭设置场景）')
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
disabledFeature.apply(disabledCtx)
check('composer picker is hidden when composerEnabled is false', !disabledSlots.has('local-suite-composer-skills'))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
