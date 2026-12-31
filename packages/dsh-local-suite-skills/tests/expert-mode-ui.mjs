/**
 * 技能专家模式界面测试：插件页「技能」标签的专家分组视图与筛选交互。
 */
const source = (await import('node:fs')).readFileSync(
  new URL('../client.js', import.meta.url), 'utf8',
)

const skills = [
  { name: 'cloudpivot-requirement-intake', description: '云枢开发需求确认与复杂需求分析', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/cloudpivot-requirement-intake/SKILL.md' },
  { name: 'cloudpivot-ztdh-rules', description: '云枢项目开发规范 ztdh 在线开发规则', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/cloudpivot-ztdh-rules/SKILL.md' },
  { name: 'data-midplatform-sync', description: '数据中台同步到云枢取数业务规则', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/data-midplatform-sync/SKILL.md' },
  { name: 'design-taste-frontend', description: '反模板化前端设计与落地页构建', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/design-taste-frontend/SKILL.md' },
  { name: 'refactoring-ui', description: '面向 Web UI 的设计规则与诊断工具集', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/refactoring-ui/SKILL.md' },
  { name: 'office', description: 'Office documents', scope: 'global', current: false, userInvocable: true, modelInvocable: true, path: 'C:/skills/office/SKILL.md' },
]

const localStorageMap = new Map()
globalThis.localStorage = {
  getItem: key => localStorageMap.has(key) ? localStorageMap.get(key) : null,
  setItem: (key, value) => localStorageMap.set(key, String(value)),
  removeItem: key => localStorageMap.delete(key),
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
  addEventListener() {}, removeEventListener() {},
  querySelector: () => null, querySelectorAll: () => [],
}
const fetchCalls = []
globalThis.fetch = async (url, options = {}) => {
  const path = String(url)
  fetchCalls.push({ path, method: String(options.method || 'GET').toUpperCase() })
  if (path.startsWith('/api/local-suite/skills')) {
    return {
      ok: true, status: 200,
      json: async () => ({ skills, complete: true, roots: [], rootInfo: [], projects: [] }),
    }
  }
  return { ok: true, status: 200, json: async () => ({ ok: true }) }
}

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
    Component, PureComponent: Component,
    Fragment: Symbol.for('react.fragment'),
    createElement(type, props, ...children) {
      const flat = children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false)
      return { type, props: { ...(props || {}), children: flat } }
    },
    useState(init) {
      const idx = hooks.index++
      if (!hooks.slots[idx]) {
        hooks.slots[idx] = { value: typeof init === 'function' ? init() : init, rerender: hooks.rerender }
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
      if (changed) hooks.effects.push({ idx, fn })
    },
    useLayoutEffect() {},
    useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
  }
}

const { hub } = (await import('../../dsh-local-suite/tests/test-kit.mjs')).loadCore()
const React = createReactMock()
const { loaded } = (await import('../../dsh-local-suite/tests/test-kit.mjs')).loadFeatureMounted('dsh-local-suite-skills', hub)
const requireWithReact = id => id === 'dsh-local-suite-hub' ? hub
  : id === 'react' ? React
    : id === 'react-dom' ? { createPortal: node => node }
      : {}
const childPlugins = []
loaded.factory(requireWithReact).apply({
  plugin(plugin) { childPlugins.push(plugin); return Promise.resolve() },
  effect: fn => fn(),
})
const feature = childPlugins.find(plugin => typeof plugin?.apply === 'function'
  && plugin.apply.toString().includes('skills: plugins tab'))
if (!feature) throw new Error('skills-manager 特征未挂载')
const noop = () => {}
const zhStrings = {
  skillListTab: '技能列表',
  expertTab: '专家分组',
  expertsTitle: '专家分组',
  expertsDesc: '按相似性组成的单一专家，点击技能标签可查看正文；单技能不建专家。',
  expertUngrouped: '其余技能没有相似同伴，保持普通技能。',
  expertSkillCount: vars => `${vars?.count ?? 0} 项技能`,
  expertSearch: '搜索专家名称、说明或成员技能',
}
const bindLocale = () => (key, vars) => {
  const value = zhStrings[key]
  return typeof value === 'function' ? value(vars) : (value || key)
}
const slotsRegistered = new Map()
feature.apply({
  effect: fn => fn(),
  locale: { register: () => noop, bind: bindLocale },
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
})
const entry = slotsRegistered.get('local-suite-skills')
const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

function flatten(node) {
  if (node === null || node === undefined || typeof node !== 'object') return []
  if (Array.isArray(node)) return node.flatMap(flatten)
  if (typeof node.type === 'function') {
    const prev = hooks
    if (prev !== null) hooks = { index: 0, slots: [], effects: [], rerender: () => {} }
    let rendered
    try {
      rendered = node.type.prototype && typeof node.type.prototype.render === 'function'
        ? new node.type(node.props).render()
        : node.type(node.props)
    } finally { if (prev !== null) hooks = prev }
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
const waitTick = () => new Promise(resolve => setTimeout(resolve, 0))

function mountTab() {
  const state = { slots: [], effects: [], props: {} }
  let tree = []
  function renderOnce() {
    const pending = []
    hooks = { index: 0, slots: state.slots, effects: pending, rerender: () => { tree = renderOnce() } }
    let out
    try {
      out = entry.renderFn(state.props)
      if (out && typeof out.type === 'function') {
        const rendered = out.type.prototype && typeof out.type.prototype.render === 'function'
          ? new out.type(out.props).render()
          : out.type(out.props)
        out = Array.isArray(rendered) ? rendered[0] : rendered
        // SkillsTabBoundary 返回 SkillsTab：用同一组 hooks 槽位渲染，useEffect 才会执行。
        if (out && typeof out.type === 'function') out = out.type(out.props)
      }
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
  return { get tree() { return tree }, rerender: renderOnce }
}

if (entry) {
  check('expert mode setting exists with Chinese label and hint', source.includes("setting: 'expertMode'")
    && source.includes("expertMode: '启用专家模式'") && source.includes('expertModeHint'))
  const tab = mountTab()
  await waitTick()
  await waitTick()
  const modeButtons = () => findNodes(tab.tree, n => n.type === 'button'
    && n.props && String(n.props.className || '').includes('lsk-mode-btn'))
  check('mode switch renders skills and expert buttons', modeButtons().length === 2
    && String(modeButtons()[0].props.children).includes('技能列表')
    && String(modeButtons()[1].props.children).includes('专家分组'))
  check('expert cards hidden in skill list mode', findNodes(tab.tree, n => n.props && n.props['data-expert-id']).length === 0)

  modeButtons()[1].props.onClick()
  await waitTick()
  await waitTick()
  const expertCards = () => findNodes(tab.tree, n => n.props && n.props['data-expert-id'])
  check('expert view renders only multi-skill experts', expertCards().length === 2
    && expertCards().map(n => n.props['data-expert-id']).join(',') === 'cloudpivot,frontend-design',
    JSON.stringify(expertCards().map(n => n.props['data-expert-id'])))
  check('expert card shows Chinese name, skill count and member tags',
    JSON.stringify(expertCards()[0].props.children).includes('云枢开发专家')
    && JSON.stringify(expertCards()[0].props.children).includes('3 项技能')
    && JSON.stringify(expertCards()[0].props.children).includes('cloudpivot-ztdh-rules'))
  check('ungrouped single skill is reported', JSON.stringify(tab.tree).includes('其余技能没有相似同伴，保持普通技能。'))
  check('expert search input filters experts', (() => {
    const search = findNodes(tab.tree, n => n.type === 'input' && n.props.type === 'search')[0]
    search.props.onChange({ target: { value: 'refactoring-ui' } })
    return expertCards().length === 1 && expertCards()[0].props['data-expert-id'] === 'frontend-design'
  })())
  const search = () => findNodes(tab.tree, n => n.type === 'input' && n.props.type === 'search')[0]
  search().props.onChange({ target: { value: '' } })
  const pill = () => findNodes(tab.tree, n => n.type === 'button' && n.props && n.props['data-skill-name'] === 'office')[0]
  check('ungrouped skill keeps a normal skill detail entry in expert view', !pill())

  modeButtons()[0].props.onClick()
  check('switching back restores normal skill rows',
    findNodes(tab.tree, n => n.type === 'article' && n.props.className === 'lsk-card').length >= 1)

  // Expert mode disabled hides the mode switch while keeping the skills tab.
  localStorageMap.set('dsh-local-suite:skills:v1', JSON.stringify({ expertMode: false }))
  const disabledPlugins = []
  loaded.factory(requireWithReact).apply({
    plugin(plugin) { disabledPlugins.push(plugin); return Promise.resolve() },
    effect: fn => fn(),
  })
  const disabledFeature = disabledPlugins.find(plugin => typeof plugin?.apply === 'function'
    && plugin.apply.toString().includes('skills: plugins tab'))
  const disabledSlots = new Map()
  disabledFeature.apply({
    ...childCtxForDisabled(),
    slots: {
      inject: (_name, fn) => fn(),
      register: (opts, renderFn) => {
        if (opts && opts.id) disabledSlots.set(opts.id, renderFn)
        return noop
      },
    },
  })
  function childCtxForDisabled() {
    return {
      effect: fn => fn(),
      locale: { register: () => noop, bind: bindLocale },
      sidebarRight: { openTab: noop },
      on: noop,
    }
  }
  const disabledRender = disabledSlots.get('local-suite-skills')
  hooks = { index: 0, slots: [], effects: [], rerender: () => {} }
  let disabledTree
  try {
    const out = disabledRender({})
    disabledTree = flatten(out && out.type === 'function' ? out.type(out.props) : out)
  } finally { hooks = null }
  check('disabling expert mode hides the mode switch',
    findNodes(disabledTree, n => n.props && String(n.props.className || '').includes('lsk-mode-btn')).length === 0)
}

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
