import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const code = fs.readFileSync(path.join(root, 'client.js'), 'utf8')

class MockComponent {
  constructor(props) { this.props = props; this.state = {} }
  setState() {}
}
const React = {
  Component: MockComponent,
  createElement: (type, props, ...children) => ({
    type,
    props: { ...(props || {}), children: children.length === 1 ? children[0] : children },
  }),
  useSyncExternalStore: (_sub, getSnap) => getSnap(),
  useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
  useEffect: () => {},
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
}

function loadModule(fetchImpl) {
  let loaded = null
  const window = {
    __ModuleLoader__: { load: (def) => { loaded = def } },
    addEventListener() {},
    removeEventListener() {},
  }
  const document = {
    createElement: () => ({ dataset: {}, remove() {} }),
    head: { appendChild() {} },
  }
  const tabs = new Map()
  let switchOn = true
  const switchListeners = new Set()
  const SuiteSwitch = (props) => React.createElement('button', {
    type: 'button', role: 'switch', 'aria-checked': props.checked ? 'true' : 'false',
    onClick: () => props.onChange(!props.checked),
  }, null)
  const hub = {
    suite: {
      registerSettingsTab(tab) {
        tabs.set(tab.id, tab)
        return () => { if (tabs.get(tab.id) === tab) tabs.delete(tab.id) }
      },
      subscribeSettingsTabs() { return () => {} },
      getSettingsTabs() { return [...tabs.values()] },
    },
    suiteReact: React,
    SuiteSwitch,
    getSuiteSwitch: () => switchOn,
    subscribeSuiteSwitches(listener) {
      switchListeners.add(listener)
      return () => switchListeners.delete(listener)
    },
  }
  vm.runInNewContext(code, { window, document, fetch: fetchImpl || (async () => { throw new Error('no fetch in test') }), setTimeout, clearTimeout })
  assert.ok(loaded && loaded.id === 'dsh-local-suite-web-crawler')
  return {
    api: loaded.factory(id => (id === 'dsh-local-suite-hub' ? hub : React)),
    hub,
    tabs,
    SuiteSwitch,
    setSwitch(value) { switchOn = value; for (const fn of [...switchListeners]) fn() },
  }
}

function makeCtx({ rightbar = true, mounted = 'session-1' } = {}) {
  const effects = []
  const slotRegs = []
  const slotInjects = []
  const tabs = new Map()
  const opened = []
  const rightbarCalls = []
  const selects = []
  let toggleCalls = 0
  const plugins = []
  const ctrl = rightbar
    ? {
        expanded: true,
        current: null,
        openTab(kind) { opened.push(kind); this.current = { kind }; this.expanded = true },
        isExpanded() { return this.expanded },
        active() { return this.current },
        toggleExpanded() { toggleCalls++; this.expanded = !this.expanded },
        mounted: { subscribe: () => () => {}, getSnapshot: () => (mounted === null ? undefined : mounted) },
      }
    : null
  const tabsSvc = rightbar
    ? {
        register: (def) => {
          if (tabs.has(def.id)) throw new Error('already registered: ' + def.id)
          tabs.set(def.id, def)
          return () => tabs.delete(def.id)
        },
      }
    : null
  const layout = rightbar
    ? {
        selectPanel: (id) => selects.push(id),
        openRightbar: (...args) => rightbarCalls.push(args),
        panelInfo: { subscribe: () => () => {} },
      }
    : null
  const slots = {
    inject: (name, cb) => { slotInjects.push(name); const d = cb(); if (d) effects.push(d); return d },
    register: (opts, comp) => { slotRegs.push({ opts, comp }); return () => {} },
    onEntryError: () => () => {},
  }
  const ctx = {
    slots,
    locale: {
      register: () => () => {},
      bind: () => (k) => ({ tabTitle: '收藏', close: '关闭', openPost: '打开', viewOnX: '查看原链接', search: '搜索', sync: '同步', incremental: '增量', closeBg: '关闭后台', image: '图片', login: '登录', settingsNav: '收藏面板' }[k] || k),
    },
    get: (name) => ({ sidebarRight: ctrl, sidebarRightTabs: tabsSvc, layout })[name],
    inject: (deps, cb) => {
      if (!rightbar) return () => {}
      const disposers = []
      const scope = {
        sidebarRight: ctrl,
        sidebarRightTabs: tabsSvc,
        layout,
        slots,
        effect: (fn) => { const d = fn(); if (d) disposers.push(d); return d },
      }
      const r = cb(scope)
      if (typeof r === 'function') disposers.push(r)
      const dispose = () => { for (const fn of disposers.splice(0).reverse()) fn() }
      effects.push(dispose)
      return dispose
    },
    effect: (fn) => { const d = fn(); if (d) effects.push(d); return d },
    plugin: (pluginDef) => { plugins.push(pluginDef); return { dispose() {} } },
  }
  return { ctx, slotRegs, slotInjects, effects, plugins, tabs, ctrl, opened, rightbarCalls, selects, toggleCount: () => toggleCalls }
}

function applyModule(mod, env) {
  mod.api.apply(env.ctx)
  assert.equal(env.plugins.length, 1, 'outer wrapper mounts exactly one child plugin')
  const result = env.plugins[0].apply(env.ctx)
  if (typeof result === 'function') env.effects.push(result)
}

const mod = loadModule()
const launcherBtn = (env) => {
  const reg = env.slotRegs.find(r => r.opts.name === 'sidebar.footer.action')
  let el = reg.comp()
  for (let i = 0; i < 3 && el && typeof el.type === 'function' && !('aria-expanded' in (el.props || {})); i++) el = el.type(el.props)
  assert.ok(el, 'footer launcher renders')
  return el
}

// 1. Official rightbar tab integration
{
  const env = makeCtx()
  applyModule(mod, env)
  assert.equal(env.tabs.size, 1)
  const def = [...env.tabs.values()][0]
  assert.equal(def.id, 'dsh-web-crawler/bookmarks')
  assert.equal(def.kind, 'dsh-web-crawler')
  assert.equal(def.title(), '收藏')
  assert.equal(def.guide[0].title(), '收藏')
  assert.deepEqual(env.opened, [], 'does not auto-open rightbar on startup')
  assert.ok(!env.slotInjects.includes('shell.overlay'), 'no overlay drawer')

  const body = env.slotRegs.find(r => r.opts.name === 'sidebar.right.pane.tab')
  const title = env.slotRegs.find(r => r.opts.name === 'sidebar.right.pane.tab.title')
  assert.equal(body.opts.key, def.id)
  assert.equal(title.opts.key, def.id)

  assert.equal(launcherBtn(env).props['aria-expanded'], false)
  launcherBtn(env).props.onClick()
  assert.deepEqual(env.opened, ['dsh-web-crawler'], 'footer launcher opens the native rightbar tab')
  assert.equal(env.rightbarCalls.length, 0, 'shell rightbar is synced by openContent, not toggled directly')
  assert.equal(env.toggleCount(), 0, 'no extra expand toggle that could collapse the panel')
  assert.equal(launcherBtn(env).props['aria-expanded'], true)

  launcherBtn(env).props.onClick()
  assert.equal(env.toggleCount(), 1, 'second click collapses rightbar')
  assert.equal(launcherBtn(env).props['aria-expanded'], false)

  for (const fn of env.effects) fn()
  assert.equal(env.tabs.size, 0, 'effect cleanup unregisters tab type')
}

// 2. Global panel (plugin market): no session rightbar mounted -> return to conversation, then open tab
{
  const env = makeCtx({ mounted: null })
  let mountedSession
  env.ctrl.mounted.getSnapshot = () => mountedSession
  applyModule(mod, env)
  launcherBtn(env).props.onClick()
  assert.deepEqual(env.selects, [null], 'leaves global panel back to the session view')
  assert.deepEqual(env.opened, [], 'waits until a session surface is mounted')
  setTimeout(() => { mountedSession = 'session-1' }, 60)
  await new Promise(resolve => setTimeout(resolve, 220))
  assert.deepEqual(env.opened, ['dsh-web-crawler'], 'opens tab once session is mounted')
  assert.equal(launcherBtn(env).props['aria-expanded'], true)
  for (const fn of env.effects) fn()
}

// 3. Host without rightbar services: launcher renders cleanly without throwing
{
  const env = makeCtx({ rightbar: false })
  applyModule(mod, env)
  assert.ok(env.slotRegs.some(r => r.opts.name === 'sidebar.footer.action'))
  assert.ok(!env.slotInjects.includes('shell.overlay'))
  assert.equal(launcherBtn(env).props['aria-expanded'], false)
  launcherBtn(env).props.onClick()
  for (const fn of env.effects) fn()
}

// 4. Footer launcher is optional: hidden when the persisted preference says so,
//    settings section registers itself, toggling back re-shows the launcher.
{
  let persisted = { showFooter: false }
  const mod2 = loadModule(async (url, options) => {
    if (String(url).includes('/api/web-crawler/action')) {
      const body = options && options.body ? JSON.parse(options.body) : {}
      if (body.action === 'configureUi' && typeof body.showFooter === 'boolean') persisted = { showFooter: body.showFooter }
      return { ok: true, json: async () => ({ ...persisted }) }
    }
    return { ok: true, json: async () => ({}) }
  })
  const env = makeCtx()
  applyModule(mod2, env)
  await new Promise(resolve => setTimeout(resolve, 20))

  const footer = env.slotRegs.find(r => r.opts.name === 'sidebar.footer.action')
  assert.ok(footer, 'footer slot still registers')
  const footerEl = footer.comp()
  assert.equal(footerEl.type(footerEl.props), null, 'footer launcher hidden while showFooter=false')

  assert.ok(!env.slotRegs.some(r => r.opts.name === 'settings.section'), 'no independent settings.section registration remains')
  const tab = mod2.tabs.get('web-crawler')
  assert.ok(tab, 'settings tab registers into the local-suite hub')
  assert.equal(tab.order, 25)
  assert.equal(tab.label(), '网络收藏')

  // Drive the settings switch and confirm it re-shows the launcher and persists.
  const tabEl = tab.render()
  const wrap = tabEl.type(tabEl.props)
  assert.equal(wrap.props['data-local-suite-web-crawler-settings'], '')
  const setRow = wrap.props.children[1]
  const switchBtn = setRow.props.children[1]
  assert.equal(switchBtn.type, mod2.SuiteSwitch)
  switchBtn.props.onChange(!switchBtn.props.checked)
  assert.notEqual(footer.comp().type(footer.comp().props), null, 'launcher re-shows synchronously')
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.deepEqual(persisted, { showFooter: true }, 'click persists the preference')
  for (const fn of env.effects) fn()
  assert.equal(mod2.tabs.size, 0, 'settings tab unregisters on cleanup')
}

// 5. The tab registry is resolved through ctx.get and polled until available.
//    (ctx.inject(['sidebarRightTabs'], cb) was observed never firing in the desktop host even
//    though ctx.get returned the registry; registering late is what keeps 收藏 from opening an
//    empty rightbar.)
{
  const env = makeCtx()
  const origGet = env.ctx.get
  let available = false
  env.ctx.get = (name) => (name === 'sidebarRightTabs' && !available ? undefined : origGet(name))
  applyModule(mod, env)
  assert.equal(env.tabs.size, 0, 'no tab registered before the registry is available')
  setTimeout(() => { available = true }, 60)
  await new Promise(resolve => setTimeout(resolve, 340))
  assert.equal(env.tabs.size, 1, 'tab type registers once ctx.get yields the registry')
  for (const fn of env.effects) fn()
  assert.equal(env.tabs.size, 0, 'cleanup unregisters the tab type')
}

console.log('sidebar-right.test.mjs: ALL PASSED')
