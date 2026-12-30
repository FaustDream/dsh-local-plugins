/**
 * 「更多」入口菜单行为测试。拆分后由 test-kit 两阶段加载主包核心与 sidebar 子包，
 * 用轻量假 React 与假槽位服务驱动，不需要浏览器或 DSH。
 */
import assert from 'node:assert/strict'
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

class Component {
  constructor(props) { this.props = props; this.state = {} }
  setState(partial) { this.state = { ...this.state, ...partial } }
}

const fragment = Symbol.for('react.fragment')
const fakeReact = {
  Component,
  createElement(type, props, ...children) {
    const normalized = children.length === 0 ? undefined : children.length === 1 ? children[0] : children
    return { type, props: { ...(props || {}), children: normalized } }
  },
  isValidElement(value) { return !!value && typeof value === 'object' && 'type' in value && 'props' in value },
  cloneElement(element, props, children) {
    return { type: element.type, props: { ...element.props, ...(props || {}), children } }
  },
  Children: {
    toArray(children) {
      if (children === undefined || children === null || children === false) return []
      return (Array.isArray(children) ? children.flat(Infinity) : [children]).filter(child => child !== null && child !== undefined && child !== false && child !== true)
    },
  },
  useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
  useEffect() {}, useRef(value) { return { current: value } }, useState(value) { return [value, () => {}] },
  useCallback(fn) { return fn }, useMemo(fn) { return fn() }, forwardRef(fn) { return fn }, memo(fn) { return fn },
}

const zh = { install: '浏览更多插件', create: '创建你的插件', nav: '更多菜单', reset: '恢复默认（全部隐藏）' }

function makeEnvironment(stored, options = {}) {
  const attrs = new Set()
  const documentElement = {
    toggleAttribute(name, force) { if (force) attrs.add(name); else attrs.delete(name) },
    removeAttribute(name) { attrs.delete(name) },
    hasAttribute(name) { return attrs.has(name) },
  }
  const navRows = options.navRows ?? 3
  const navRoot = { querySelectorAll: () => new Array(navRows).fill({}) }
  const anchor = { closest: tag => (tag === 'nav' ? navRoot : null) }
  const styleEl = { remove() {}, textContent: '' }
  globalThis.document = {
    documentElement,
    body: {},
    head: { appendChild() {} },
    createElement() { return styleEl },
    querySelector(selector) {
      if (selector.includes('panelList') && selector.includes('moreAnchor')) return options.noSidebarDom ? null : anchor
      return null
    },
  }
  const storage = new Map()
  if (stored !== undefined) storage.set('dsh-local-suite:entry-menu:v1', JSON.stringify(stored))
  const localStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => { storage.set(key, String(value)) },
    removeItem: key => { storage.delete(key) },
  }
  let coreHub, loaded, source, mounted, mountedWithReact
  const originalError = console.error
  console.error = () => {}
  try {
    coreHub = loadCore().hub
    globalThis.window.localStorage = localStorage
    const result = loadFeatureMounted('dsh-local-suite-sidebar', coreHub)
    loaded = result.loaded
    source = result.source
    mounted = result.mounted
    assert.equal(loaded.id, 'dsh-local-suite-sidebar', 'feature bundle keeps its own module id')
    assert.ok(source.includes('data-entry-menu-reset'), 'entry-menu lives in the sidebar bundle')
    globalThis.window.localStorage = localStorage
    const api = loaded.factory(id => (id === 'dsh-local-suite-hub' ? coreHub : (id === 'react' ? fakeReact : undefined)))
    mountedWithReact = []
    api.apply({
      plugin(plugin) { mountedWithReact.push(plugin); return { then(resolve) { return resolve() } } },
      effect(fn) { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
    })
  } finally {
    console.error = originalError
  }
  // Identify entry-menu by its own settings key (feature order may change when
  // factories are grouped by domain).
  const isEntryMenu = plugin => typeof plugin?.apply === 'function'
    && plugin.apply.toString().includes('data-dsh-suite-hide-sidebar-more')
  assert.ok(mounted.some(isEntryMenu), 'entry-menu feature mounted')
  const feature = mountedWithReact.find(isEntryMenu)
  if (!feature) throw new Error('entry-menu feature was not mounted')

  const entriesMap = {}
  const makeEntry = () => ({
    options: { id: 'entry-customization' },
    component: props => ({
      type: fragment,
      props: {
        children: [
          { type: 'div', props: { children: '自动化任务' } },
          { type: 'button', props: { onSelect: 'install', children: props.t('install') } },
          { type: 'button', props: { onSelect: 'create', children: props.t('create') } },
        ],
      },
    }),
  })
  entriesMap['sidebar.panellist.actions'] = [makeEntry()]
  entriesMap['conversation.session.header.views.actions'] = [makeEntry()]
  entriesMap['sidebar.right.tab.guide.actions'] = [makeEntry()]
  if (options.extraSidebarAction) entriesMap['sidebar.panellist.actions'].push({ options: { id: 'someone-else' }, component: () => null })

  const cleanups = []
  const fakeSlots = {
    entries: name => entriesMap[name] || [],
    entriesOfSlot: name => (name === 'sidebar.panellist' ? [{}, {}, {}] : entriesMap[name] || []),
    subscribe: () => () => {},
    inject: () => () => {},
    register: () => () => {},
  }
  const ctx = {
    effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup) },
    locale: {
      register: () => () => {},
      bind: () => key => zh[key] ?? key,
    },
    slots: fakeSlots,
  }
  feature.apply(ctx)

  const t = key => zh[key] ?? key
  const renderEntry = region => {
    const entry = entriesMap[{
      sidebar: 'sidebar.panellist.actions',
      conversation: 'conversation.session.header.views.actions',
      rightbar: 'sidebar.right.tab.guide.actions',
    }[region]][0]
    const element = entry.component({ t, entries: [], region, onOpen() {}, onDismiss() {}, browsePlugins() {}, createPlugin() {}, renderFactorySlot() {} })
    return fakeReact.Children.toArray(element.props.children).map(child => child.props.children)
  }
  const dispose = () => { for (const cleanup of cleanups.splice(0)) cleanup() }
  return { attrs, storage, entriesMap, renderEntry, dispose }
}

// 1. Default: everything hidden, both empty triggers hidden.
{
  const env = makeEnvironment(undefined)
  check('default hides both footer entries in the sidebar menu', JSON.stringify(env.renderEntry('sidebar')) === JSON.stringify(['自动化任务']), JSON.stringify(env.renderEntry('sidebar')))
  check('default hides both footer entries in the conversation menu', JSON.stringify(env.renderEntry('conversation')) === JSON.stringify(['自动化任务']))
  check('default hides both footer entries in the rightbar menu', JSON.stringify(env.renderEntry('rightbar')) === JSON.stringify(['自动化任务']))
  check('default hides the sidebar and rightbar More triggers', env.attrs.has('data-dsh-suite-hide-sidebar-more') && env.attrs.has('data-dsh-suite-hide-rightbar-more'))
  env.dispose()
  check('dispose removes the trigger attributes and restores components', !env.attrs.has('data-dsh-suite-hide-sidebar-more') && env.entriesMap['sidebar.panellist.actions'][0].component.displayName === undefined)
}

// 2. Stored choices apply per region and per action.
{
  const env = makeEnvironment({ sidebar: { browse: true, create: false }, rightbar: { browse: false, create: true } })
  check('sidebar browse entry can be shown independently', JSON.stringify(env.renderEntry('sidebar')) === JSON.stringify(['自动化任务', '浏览更多插件']))
  check('rightbar create entry can be shown independently', JSON.stringify(env.renderEntry('rightbar')) === JSON.stringify(['自动化任务', '创建你的插件']))
  check('conversation stays hidden when untouched', JSON.stringify(env.renderEntry('conversation')) === JSON.stringify(['自动化任务']))
  check('showing an entry keeps its More trigger visible', !env.attrs.has('data-dsh-suite-hide-sidebar-more') && !env.attrs.has('data-dsh-suite-hide-rightbar-more'))
}

// 3. Non-boolean or malformed stored values stay hidden.
{
  const env = makeEnvironment({ sidebar: { browse: 'yes', create: 1 }, conversation: 'all', rightbar: null })
  check('malformed stored settings fall back to hidden', ['sidebar', 'conversation', 'rightbar'].every(region => env.renderEntry(region).length === 1))
  check('malformed stored settings keep both triggers hidden', env.attrs.has('data-dsh-suite-hide-sidebar-more') && env.attrs.has('data-dsh-suite-hide-rightbar-more'))
}

// 4. Other plugins or unpinned panels keep the sidebar More trigger.
{
  const env = makeEnvironment(undefined, { extraSidebarAction: true })
  check('another sidebar action keeps the More trigger visible', !env.attrs.has('data-dsh-suite-hide-sidebar-more'))
  check('rightbar trigger is still hidden independently', env.attrs.has('data-dsh-suite-hide-rightbar-more'))
}
{
  const env = makeEnvironment(undefined, { navRows: 2 })
  check('an unpinned sidebar panel keeps the More trigger visible', !env.attrs.has('data-dsh-suite-hide-sidebar-more'))
}
{
  const env = makeEnvironment(undefined, { noSidebarDom: true })
  check('missing sidebar DOM keeps the More trigger attribute off', !env.attrs.has('data-dsh-suite-hide-sidebar-more'))
}

console.log(results.join('\n'))
process.exitCode = results.some(result => result.startsWith('FAIL')) ? 1 : 0
