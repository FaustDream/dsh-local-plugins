// dsh-local-suite — client half.
// One bundle, nine features, grouped by domain below (settings hub → visibility
// & sidebar → conversation tabs → more menus → files → session move → rainbow →
// skills). Each feature factory is mounted as its own Cordis child plugin, so
// its `inject` list decides when it activates: a missing optional service parks
// only that feature instead of suspending the whole suite.
window.__ModuleLoader__.load({
  id: 'dsh-local-suite',
  factory(require) {
    const features = []
    /** 功能分类总览：设置标签与 Host 路由的对照表，便于按领域维护。 */
    const FEATURE_CATALOG = Object.freeze([
      { id: 'integrated-settings', domain: '设置中枢', settings: '通用 / 侧边栏与显隐 / 文件夹与文件 / 技能功能 / 彩虹输入框', routes: [] },
      { id: 'sidebar-tidy', domain: '界面显隐与侧边栏', settings: '侧边栏与显隐', routes: [] },
      { id: 'conversation-tabs', domain: '对话标签页', settings: '通用（功能入口）', routes: [] },
      { id: 'entry-menu', domain: '更多菜单精简', settings: '侧边栏与显隐', routes: [] },
      { id: 'workspace-show-files', domain: '文件与文件夹', settings: '文件夹与文件', routes: ['/api/local-suite/folder-list', '/api/local-suite/folder-create', '/api/local-suite/folder-rename', '/api/local-suite/folder-delete', '/api/local-suite/workspace-archives'] },
      { id: 'file-editor', domain: '文件与文件夹', settings: '文件夹与文件', routes: ['/api/local-suite/session-file'] },
      { id: 'session-move', domain: '会话跨工作区移动', settings: '通用（拖动手柄开关）', routes: ['/session-move'] },
      { id: 'rainbow', domain: '外观', settings: '彩虹输入框', routes: [] },
      { id: 'skills-manager', domain: '技能与技能市场', settings: '技能功能', routes: ['/api/local-suite/skills', '/api/local-suite/skill-market-search'] },
    ])

    // ---- shared integrated settings hub ----
    // The suite grows beyond the sidebar. Every feature contributes one small
    // tab here instead of registering its own top-level Settings entry.
    const suiteReact = require('react')
    const settingsTabs = new Map()
    const settingsListeners = new Set()
    let settingsSnapshot = []
    function publishSettingsTabs() {
      settingsSnapshot = [...settingsTabs.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      for (const listener of [...settingsListeners]) {
        try { listener() } catch {}
      }
    }
    const suite = {
      registerSettingsTab(tab) {
        if (!tab || typeof tab.id !== 'string' || typeof tab.render !== 'function') return () => {}
        const entry = { ...tab }
        settingsTabs.set(entry.id, entry)
        publishSettingsTabs()
        return () => {
          if (settingsTabs.get(entry.id) !== entry) return
          settingsTabs.delete(entry.id)
          publishSettingsTabs()
        }
      },
      subscribeSettingsTabs(listener) {
        settingsListeners.add(listener)
        return () => { settingsListeners.delete(listener) }
      },
      getSettingsTabs() { return settingsSnapshot },
      registerSettingsSection(section) {
        if (!section || typeof section.id !== 'string' || typeof section.render !== 'function') return () => {}
        const entry = { ...section }
        settingsSections.set(entry.id, entry)
        publishSettingsSections()
        return () => {
          if (settingsSections.get(entry.id) !== entry) return
          settingsSections.delete(entry.id)
          publishSettingsSections()
        }
      },
      subscribeSettingsSections(listener) {
        settingsSectionListeners.add(listener)
        return () => { settingsSectionListeners.delete(listener) }
      },
      getSettingsSections() { return settingsSectionsSnapshot },
    }
    const settingsSections = new Map()
    const settingsSectionListeners = new Set()
    let settingsSectionsSnapshot = []
    function publishSettingsSections() {
      settingsSectionsSnapshot = [...settingsSections.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      for (const listener of [...settingsSectionListeners]) {
        try { listener() } catch {}
      }
    }

    // Shared switch for the left-sidebar drag-to-move handle, persisted locally
    // so the general settings section and the row handle stay in sync.
    const DRAG_SETTINGS_KEY = 'dsh-local-suite:session-drag:v1'
    const dragListeners = new Set()
    let dragSettings = { enabled: true }
    try {
      const raw = JSON.parse(window.localStorage.getItem(DRAG_SETTINGS_KEY) || 'null')
      if (raw && typeof raw === 'object') dragSettings = { enabled: raw.enabled !== false }
    } catch {}
    function setDragSettings(next) {
      dragSettings = { enabled: next.enabled !== false }
      try { window.localStorage.setItem(DRAG_SETTINGS_KEY, JSON.stringify(dragSettings)) } catch {}
      for (const listener of [...dragListeners]) {
        try { listener() } catch {}
      }
    }
    const getDragSettings = () => dragSettings
    const subscribeDragSettings = (listener) => {
      dragListeners.add(listener)
      return () => dragListeners.delete(listener)
    }

    // Master switches for the small features listed in the 通用 tab. All default
    // on; turning one off disables that feature immediately until turned back on.
    const SUITE_SWITCHES_KEY = 'dsh-local-suite:features:v1'
    const SUITE_SWITCH_DEFAULTS = Object.freeze({
      visibility: true,
      conversationTabs: true,
      folderChat: true,
      workspaceArchives: true,
      fileEditor: true,
      skills: true,
    })
    const suiteSwitchListeners = new Set()
    let suiteSwitches = { ...SUITE_SWITCH_DEFAULTS }
    try {
      const raw = JSON.parse(window.localStorage.getItem(SUITE_SWITCHES_KEY) || 'null')
      if (raw && typeof raw === 'object') {
        suiteSwitches = Object.fromEntries(
          Object.keys(SUITE_SWITCH_DEFAULTS).map(key => [key, raw[key] !== false]))
      }
    } catch {}
    function getSuiteSwitches() { return suiteSwitches }
    function getSuiteSwitch(key) { return suiteSwitches[key] !== false }
    function setSuiteSwitch(key, enabled) {
      if (!(key in SUITE_SWITCH_DEFAULTS) || getSuiteSwitch(key) === (enabled !== false)) return
      suiteSwitches = { ...suiteSwitches, [key]: enabled !== false }
      try { window.localStorage.setItem(SUITE_SWITCHES_KEY, JSON.stringify(suiteSwitches)) } catch {}
      for (const listener of [...suiteSwitchListeners]) {
        try { listener() } catch {}
      }
    }
    function subscribeSuiteSwitches(listener) {
      suiteSwitchListeners.add(listener)
      return () => suiteSwitchListeners.delete(listener)
    }

    /** Shared pill toggle used by the 通用 switches and the settings lists. */
    function SuiteSwitch(props) {
      const h = suiteReact.createElement
      const checked = props.checked === true
      return h('button', {
        type: 'button', role: 'switch', 'aria-checked': checked ? 'true' : 'false',
        title: props.title,
        'data-suite-switch': props.switchKey,
        'data-setting': props.setting,
        'data-local-suite-switch': '',
        onClick: (event) => {
          if (props.stopPropagation !== false) event.stopPropagation()
          props.onChange(!checked)
        },
        style: {
          position: 'relative', display: 'inline-flex', alignItems: 'center',
          width: 30, height: 17, padding: 0, flexShrink: 0,
          border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 999,
          background: checked ? 'var(--dsw-alias-button-info-fill)' : 'var(--dsw-alias-bg-layer-2)',
          cursor: 'pointer', transition: 'background-color 160ms ease, border-color 160ms ease',
        },
      }, h('span', {
        style: {
          position: 'absolute', top: 2, left: checked ? 15 : 2,
          width: 11, height: 11, borderRadius: '50%',
          background: 'var(--dsw-alias-bg-base)',
          boxShadow: 'var(--dsw-elevation-soft)',
          transition: 'left 160ms cubic-bezier(.2,.8,.2,1)',
        },
      }))
    }
    // Set by the bundle apply() so the always-mounted settings child plugin can
    // subscribe to switch changes without the wrapper touching ctx.effect.
    let switchSyncHook = null

    class SettingsTabBoundary extends suiteReact.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      componentDidUpdate(previous) {
        if (previous.tabId !== this.props.tabId && this.state.error !== null) {
          this.setState({ error: null })
        }
      }
      componentDidCatch(error, info) {
        console.error('[dsh-local-suite] settings tab crashed', this.props.tabId, error, info)
      }
      render() {
        if (this.state.error === null) return this.props.children
        return suiteReact.createElement('div', {
          role: 'alert',
          'aria-live': 'assertive',
          style: {
            padding: 12, borderRadius: 'var(--dsw-radius-sm)',
            border: '1px solid var(--dsw-alias-border-l2)',
            color: 'var(--dsw-alias-label-primary)', fontSize: 12, lineHeight: 1.6,
          },
        }, [
          suiteReact.createElement('div', { key: 'msg' }, `此设置标签加载失败：${String(this.state.error)}`),
          suiteReact.createElement('button', {
            key: 'retry', type: 'button',
            style: {
              marginTop: 8, padding: '4px 10px', font: 'inherit', fontSize: 12, cursor: 'pointer',
              border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
              background: 'transparent', color: 'var(--dsw-alias-label-primary)',
            },
            onClick: () => this.setState({ error: null }),
          }, '重试'),
        ])
      }
    }

    // The tab's render function must run as a descendant of the error boundary.
    // Calling it while building the boundary's props would throw in the parent
    // render, where this boundary cannot catch it and the whole settings page
    // goes blank.
    function SettingsTabBody({ tab }) {
      return tab.render({})
    }

    /** One tab that stacks the settings sections contributed by several features. */
    function GroupedSettings(props) {
      const h = suiteReact.createElement
      const tab = props?.tab ?? 'folder-and-file'
      const sections = suiteReact.useSyncExternalStore(
        suite.subscribeSettingsSections,
        suite.getSettingsSections,
        suite.getSettingsSections,
      ).filter((section) => (section.tab ?? 'folder-and-file') === tab)
      if (sections.length === 0) {
        return h('div', {
          style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
        }, '暂无可设置的功能')
      }
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 18 },
        'data-local-suite-grouped-settings': '',
      }, sections.map((section, index) => h('div', {
        key: section.id,
        style: index === 0 ? {} : { borderTop: '1px solid var(--dsw-alias-border-l1)', paddingTop: 14 },
      }, [
        h('div', {
          key: 'heading',
          style: { fontSize: 13, fontWeight: 600, color: 'var(--dsw-alias-label-primary)', marginBottom: 6 },
        }, typeof section.title === 'function' ? section.title() : (section.title || section.id)),
        h(SettingsTabBoundary, { key: 'body', tabId: section.id },
          h(SettingsTabBody, { tab: section })),
      ])))
    }
    // Expose the section renderer so the "侧边栏与显隐" tab can stack its own
    // controls together with sections contributed by other features.
    suite.GroupedSettings = GroupedSettings

    function GeneralSettings() {
      return suiteReact.createElement(GroupedSettings, { tab: 'general' })
    }

    function GeneralHints() {
      const h = suiteReact.createElement
      const rows = [
        ['visibility', '显隐与更多菜单', '左侧工作区/插件栏/对话标签、右侧边栏选项、以及三个「…」更多菜单的显隐开关，统一在「侧边栏与显隐」标签。'],
        ['conversationTabs', '会话标签页改名与排序', '会话顶部「更多会话视图」→「管理标签页…」可重命名并上下移动标签页，支持「当前会话」与「全局」两种互斥生效范围。'],
        ['folderChat', '添加文件夹到对话', '右键目录（工作区文件树或文件夹面板）→「添加文件夹到对话」，以 @目录/ 引用插入草稿，不发送。'],
        ['workspaceArchives', '当前工作区归档对话', '右键工作区 →「显示当前工作区归档对话」，右侧栏只显示该目录的归档会话，可一键恢复并打开。'],
        ['fileEditor', '文件原生预览与编辑', '右侧打开文件按格式原生渲染（Markdown / CSV / 代码等），工具栏「编辑」进入编辑态并保存。'],
        ['skills', '技能管理与技能市场', '插件页「技能」标签：管理项目/全局技能，并可从内置中文技能库与精选仓库安装。'],
      ]
      const switches = suiteReact.useSyncExternalStore(
        subscribeSuiteSwitches, getSuiteSwitches, getSuiteSwitches)
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 760 },
      }, rows.map(([key, name, hint]) => h('div', {
        key: name,
        style: { padding: '6px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      }, [
        h('div', { key: 'head', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 } }, [
          h('span', { key: 'name', style: { fontSize: 12, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, name),
          h('label', {
            key: 'toggle',
            style: { display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
          }, [
            h(SuiteSwitch, {
              key: 'input', switchKey: key,
              checked: switches[key] !== false,
              onChange: (checked) => setSuiteSwitch(key, checked),
            }),
          ]),
        ]),
        h('div', { key: 'hint', style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', marginTop: 2 } }, hint),
      ])))
    }

    function IntegratedSettings() {
      const h = suiteReact.createElement
      const tabs = suiteReact.useSyncExternalStore(
        suite.subscribeSettingsTabs,
        suite.getSettingsTabs,
        suite.getSettingsTabs,
      )
      const [active, setActive] = suiteReact.useState('')
      suiteReact.useEffect(() => {
        if (tabs.length === 0) return
        if (!tabs.some((tab) => tab.id === active)) setActive(tabs[0].id)
      }, [tabs, active])
      const current = tabs.find((tab) => tab.id === active) ?? tabs[0]
      const tabStyle = (selected) => ({
        padding: '5px 12px', border: 0, borderRadius: 'var(--dsw-radius-xs)',
        background: selected ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
        color: selected ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
        cursor: 'pointer', font: 'inherit', fontSize: 12, whiteSpace: 'nowrap',
      })
      const labelOf = (tab) => {
        try { return typeof tab.label === 'function' ? tab.label() : tab.label }
        catch { return tab.id }
      }
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 14, fontFamily: 'var(--dsw-font-family)' },
        'data-local-suite-integrated-settings': '',
      }, [
        h('div', { key: 'title', style: { fontSize: 14, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, '集成设置'),
        h('div', {
          key: 'tabs', role: 'tablist', 'aria-label': '集成设置',
          style: { display: 'flex', flexWrap: 'wrap', gap: 4, paddingBottom: 8, borderBottom: '1px solid var(--dsw-alias-border-l1)' },
        }, tabs.map((tab) => h('button', {
          key: tab.id, type: 'button', role: 'tab',
          'aria-controls': 'local-suite-settings-panel',
          'aria-selected': current?.id === tab.id,
          style: tabStyle(current?.id === tab.id),
          onClick: () => setActive(tab.id),
        }, labelOf(tab)))),
        current
          ? h('div', { key: 'body', id: 'local-suite-settings-panel', role: 'tabpanel' },
            h(SettingsTabBoundary, { key: current.id, tabId: current.id },
              h(SettingsTabBody, { tab: current })))
          : h('div', {
            key: 'empty', style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
          }, '暂无可设置的功能'),
      ])
    }

    function make_integrated_settings(require) {
      return {
        inject: ['slots'],
        apply(ctx) {
          if (switchSyncHook !== null) {
            ctx.effect(() => subscribeSuiteSwitches(switchSyncHook), 'integrated-settings: feature switches')
          }
          ctx.slots.inject('settings.section', () => ctx.slots.register(
            {
              name: 'settings.section',
              id: 'local-suite-settings',
              order: 8,
              label: () => '本地工具设置',
            },
            () => suiteReact.createElement(IntegratedSettings),
          ))
          ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register(
            { name: 'plugins.bundle.config', key: 'dsh-local-suite' },
            (props) => props !== null && typeof props === 'object' && props.view === 'summary'
              ? suiteReact.createElement('span', null, '本地工具：侧边栏、文件夹预览、技能等功能的集成设置')
              : suiteReact.createElement(IntegratedSettings),
          ))
          const disposeGeneralTab = suite.registerSettingsTab({
            id: 'general',
            order: 5,
            label: () => '通用',
            render: () => suiteReact.createElement(GeneralSettings),
          })
          ctx.effect(() => disposeGeneralTab, 'integrated-settings: general tab')
          const disposeGeneralHints = suite.registerSettingsSection({
            id: 'general-hints',
            tab: 'general',
            order: 90,
            title: () => '小功能一览',
            render: () => suiteReact.createElement(GeneralHints),
          })
          ctx.effect(() => disposeGeneralHints, 'integrated-settings: general hints')
          const disposeFolderFileTab = suite.registerSettingsTab({
            id: 'folder-and-file',
            order: 20,
            label: () => '文件夹与文件',
            render: () => suiteReact.createElement(GroupedSettings, { tab: 'folder-and-file' }),
          })
          ctx.effect(() => disposeFolderFileTab, 'integrated-settings: folder-and-file tab')
        },
      }
    }
    features.push(['integrated-settings', make_integrated_settings])

    // ==================== 域 1：界面显隐与侧边栏 ====================
    // ---- feature: sidebar-tidy ----
    function make_sidebar_tidy(require, suite) {

  var module = { exports: {} }
  var exports = module.exports

  const React = require('react')

  const NS = 'dsh-sidebar-tidy'
  const STORAGE_KEY = 'dsh-sidebar-tidy:v1'
  const CATALOG_KEY = 'dsh-sidebar-tidy:catalog'
  const WORKSPACE_ATTR = 'data-dst-workspace'
  const PLUGINS_ATTR = 'data-dst-plugins'
  const TABS_ATTR = 'data-dst-conv-tabs'

  const DEFAULTS = {
    workspace: 'expanded',
    plugins: 'expanded',
    convTabs: 'shown',
    hiddenTabs: [],
    hiddenPlugins: [],
    hiddenWorkspaces: [],
    hiddenBottom: [],
    hiddenRightbar: [],
    pluginOrder: [],
    // The native bottom "更多" / Settings launcher is never hidden by this
    // feature; older builds stored `showPluginMore` / `showMoreTrigger: false`
    // switches and such saves are simply ignored now.
    remember: true,
    showFooter: true,
  }

  function stringList(value) {
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string' && item !== '') : []
  }

  function normalize(raw) {
    const value = raw !== null && typeof raw === 'object' ? raw : {}
    return {
      workspace: value.workspace === 'collapsed' ? 'collapsed' : 'expanded',
      plugins: value.plugins === 'collapsed' ? 'collapsed' : 'expanded',
      convTabs: value.convTabs === 'hidden' ? 'hidden' : 'shown',
      hiddenTabs: stringList(value.hiddenTabs),
      hiddenPlugins: stringList(value.hiddenPlugins),
      hiddenWorkspaces: stringList(value.hiddenWorkspaces),
      // Settings always stays in the native bottom menu; older saves hid it
      // while the top gear existed, so drop that legacy hide on load.
      hiddenBottom: stringList(value.hiddenBottom).filter((label) => label !== '设置'),
      hiddenRightbar: stringList(value.hiddenRightbar),
      pluginOrder: stringList(value.pluginOrder),
      remember: value.remember !== false,
      showFooter: value.showFooter !== false,
    }
  }
  function readStored(key) {
    try {
      const raw = localStorage.getItem(key)
      if (raw === null) return null
      return JSON.parse(raw)
    } catch {
      return null
    }
  }

  function writeStored(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage unavailable — the toggle still works for this page */
    }
  }

  const storedState = readStored(STORAGE_KEY)
  const normalizedStored = storedState === null ? null : normalize(storedState)
  // `remember: false` is itself remembered: the display choices fall back to
  // DEFAULTS on every launch, but the checkbox must stay unchecked instead of
  // silently flipping back to "remember".
  let state = normalizedStored === null
    ? { ...DEFAULTS }
    : normalizedStored.remember ? { ...normalizedStored } : { ...DEFAULTS, remember: false }

  const storedCatalog = readStored(CATALOG_KEY)
  let catalog = {
    tabs: stringList(storedCatalog && storedCatalog.tabs),
    plugins: stringList(storedCatalog && storedCatalog.plugins),
    workspaces: Array.isArray(storedCatalog && storedCatalog.workspaces)
      ? storedCatalog.workspaces
        .filter((item) => item !== null && typeof item === 'object' && typeof item.label === 'string')
        .map((item) => ({ label: item.label, depth: Number.isFinite(item.depth) ? item.depth : 0 }))
      : [],
    bottom: Array.isArray(storedCatalog && storedCatalog.bottom) && storedCatalog.bottom.length > 0
      ? stringList(storedCatalog.bottom)
      : ['设置', '意见反馈', '登录'],
    rightbar: Array.isArray(storedCatalog && storedCatalog.rightbar)
      ? storedCatalog.rightbar
        .filter((item) => item !== null && typeof item === 'object' && typeof item.label === 'string' && typeof item.key === 'string')
        .map((item) => ({ label: item.label, key: item.key, attr: item.attr === 'data-sidebar-right-tab' ? item.attr : 'data-sidebar-right-guide-entry' }))
      : [],
  }

  const listeners = new Set()
  const catalogListeners = new Set()
  let rightbarSlotEntries = () => []
  let lastHidden = { tabs: 0, plugins: 0, workspaces: 0 }
  let accountTriggerEl = null

  function paint() {
    const body = document.body
    if (body === null) return
    body.setAttribute(WORKSPACE_ATTR, state.workspace)
    body.setAttribute(PLUGINS_ATTR, state.plugins)
    body.setAttribute(TABS_ATTR, state.convTabs)
    body.setAttribute('data-dst-footer', state.showFooter ? 'on' : 'off')
  }

  function notify() {
    for (const listener of listeners) {
      try { listener(state) } catch { /* a broken subscriber must not break the toggle */ }
    }
  }

  function commit(patch) {
    state = { ...state, ...patch }
    // Always persist, including `remember: false`: otherwise turning
    // "remember" off would leave the old `remember: true` record in storage
    // and the next launch would silently restore it. On load a stored
    // `remember: false` makes the suite start from DEFAULTS.
    writeStored(STORAGE_KEY, state)
    paint()
    applyVisibility()
    notify()
  }

  function subscribe(listener) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }

  function useTidyState() {
    const [, force] = React.useReducer((n) => n + 1, 0)
    React.useEffect(() => subscribe(() => force()), [])
    return state
  }

  function subscribeCatalog(listener) {
    catalogListeners.add(listener)
    return () => { catalogListeners.delete(listener) }
  }

  function useCatalog() {
    const [, force] = React.useReducer((n) => n + 1, 0)
    return {
      tabs: Array.isArray(catalog.tabs) ? catalog.tabs : [],
      plugins: Array.isArray(catalog.plugins) ? catalog.plugins : [],
      workspaces: Array.isArray(catalog.workspaces) ? catalog.workspaces : [],
      bottom: Array.isArray(catalog.bottom) && catalog.bottom.length > 0 ? catalog.bottom : ['设置', '意见反馈', '登录'],
      rightbar: Array.isArray(catalog.rightbar) ? catalog.rightbar : [],
    }
  }


  /* ------------------------------------------------------------------ DOM */

  function scrollport() {
    return document.querySelector('[data-sidebar-scrollport]')
  }

  function tabButtons() {
    const root = document.querySelector('[data-conversation-tabs]')
    return root === null ? [] : Array.from(root.querySelectorAll('button'))
  }

  function pluginButtons() {
    const host = scrollport()
    if (host === null) return []
    let nav = null
    for (const child of Array.from(host.children)) {
      if (child.tagName === 'NAV') { nav = child; break }
    }
    return nav === null ? [] : Array.from(nav.querySelectorAll('button')).filter((button) => !button.hasAttribute('data-dst-settings-row'))
  }

  function workspaceRows() {
    const host = scrollport()
    return host === null ? [] : Array.from(host.querySelectorAll('[data-row-key]'))
  }

  /** Right-sidebar guide cards and open tab chips, keyed by their DOM id. */
  function rightbarItems() {
    const items = []
    const seen = new Set()
    for (const element of document.querySelectorAll('[data-sidebar-right-guide-entry], [data-sidebar-right-tab]')) {
      const isChip = element.hasAttribute('data-sidebar-right-tab')
      if (isChip && element.tagName !== 'SPAN') continue
      const attr = isChip ? 'data-sidebar-right-tab' : 'data-sidebar-right-guide-entry'
      const key = element.getAttribute(attr)
      if (key === null || key === '') continue
      const title = element.querySelector('[class*="entryTitle"]')?.textContent ?? element.textContent
      const label = String(title ?? '').trim().split('\n')[0]
      if (label === '' || isUtilityLabel(label)) continue
      const id = attr + ':' + key + ':' + label
      if (seen.has(id)) continue
      seen.add(id)
      items.push({ label, key, attr })
    }
    return items
  }

  function panelItems() {
    const host = scrollport()
    if (host === null) return []
    let nav = null
    for (const child of Array.from(host.children)) {
      if (child.tagName === 'NAV') { nav = child; break }
    }
    if (nav === null) return []
    const items = []
    for (const child of Array.from(nav.children)) {
      if (typeof child.hasAttribute === 'function' && child.hasAttribute('data-dst-settings-row')) continue
      let button = null
      if (child.tagName === 'BUTTON') button = child
      else if (typeof child.querySelector === 'function') button = child.querySelector('button[aria-label]')
      if (button === null) continue
      const label = buttonLabel(button)
      if (label === '' || isUtilityLabel(label)) continue
      items.push({ item: child, button, label })
    }
    return items
  }

  function effectivePluginOrder() {
    const current = []
    for (const entry of panelItems()) {
      if (!current.includes(entry.label)) current.push(entry.label)
    }
    const order = state.pluginOrder.filter((label) => current.includes(label))
    for (const label of current) {
      if (!order.includes(label)) order.push(label)
    }
    return order
  }

  function movePlugin(label, delta) {
    const order = effectivePluginOrder()
    const index = order.indexOf(label)
    if (index === -1) return
    const target = index + delta
    if (target < 0 || target >= order.length) return
    const next = order.slice()
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    commit({ pluginOrder: next })
  }

  /* ------------------------------------------------------------ drag sort */

  let dragInstalled = false
  let dragState = null
  let justDragged = false

  function inPluginNav(element) {
    if (element === null || element === undefined || typeof element.closest !== 'function') return false
    const nav = element.closest('[data-sidebar-scrollport] nav')
    return nav !== null
  }

  function setupDragReorder() {
    if (dragInstalled) return () => {}
    dragInstalled = true
    const listeners = []
    const on = (type, handler) => {
      document.addEventListener(type, handler, true)
      listeners.push(() => document.removeEventListener(type, handler, true))
    }

    // Make the row draggable right before a drag gesture can start, even if a
    // React re-render just stripped the attribute.
    on('pointerdown', (event) => {
      if (!inPluginNav(event.target)) return
      const button = event.target.closest('button[aria-label]')
      if (button === null || button.hasAttribute('data-dst-settings-row')) return
      const label = button.getAttribute('aria-label')
      if (label === null || isUtilityLabel(label)) return
      const nav = button.closest('nav')
      let item = button
      while (item.parentElement !== null && item.parentElement !== nav) item = item.parentElement
      if (item.parentElement === nav) {
        item.setAttribute('draggable', 'true')
        item.setAttribute('data-dst-drag-label', label)
      }
    })

    on('dragstart', (event) => {
      const item = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-dst-drag-label]') : null
      if (item === null || !inPluginNav(item)) return
      dragState = { label: item.getAttribute('data-dst-drag-label') }
      justDragged = true
      try {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', dragState.label)
      } catch { /* dataTransfer may be protected */ }
      item.style.opacity = '0.45'
    })

    on('dragover', (event) => {
      if (dragState === null) return
      if (!inPluginNav(event.target)) return
      event.preventDefault()
      try { event.dataTransfer.dropEffect = 'move' } catch { /* ignore */ }
    })

    on('drop', (event) => {
      if (dragState === null) return
      const item = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-dst-drag-label]') : null
      if (item === null || !inPluginNav(item)) { dragState = null; return }
      event.preventDefault()
      const targetLabel = item.getAttribute('data-dst-drag-label')
      const rect = item.getBoundingClientRect()
      const before = event.clientY < rect.top + rect.height / 2
      const order = effectivePluginOrder()
      if (targetLabel !== dragState.label) {
        const without = order.filter((label) => label !== dragState.label)
        let index = without.indexOf(targetLabel)
        if (index === -1) index = without.length
        if (!before) index += 1
        without.splice(index, 0, dragState.label)
        commit({ pluginOrder: without })
      }
      dragState = null
    })

    on('dragend', () => {
      dragState = null
      for (const element of document.querySelectorAll('[data-dst-drag-label]')) {
        element.style.opacity = ''
      }
      setTimeout(() => { justDragged = false }, 60)
    })

    // A drag that ends on a panel button must not also open that panel.
    on('click', (event) => {
      if (!justDragged) return
      if (inPluginNav(event.target)) {
        event.preventDefault()
        event.stopPropagation()
      }
      justDragged = false
    })

    return () => {
      for (const off of listeners.splice(0)) off()
      dragState = null
      justDragged = false
      dragInstalled = false
    }
  }

  function buttonLabel(button) {
    return String(button.getAttribute('aria-label') || button.textContent || '').trim()
  }

  function rowLabel(row) {
    const label = row.querySelector('.bw-row-label') || row.querySelector('[class*="label"]')
    return String(label === null ? row.textContent : label.textContent || '').trim()
  }

  function rowIndent(row) {
    const raw = row.style.getPropertyValue('--bw-indent')
    const parsed = parseFloat(raw)
    if (Number.isFinite(parsed)) return parsed
    try {
      return parseFloat(getComputedStyle(row).paddingLeft) || 0
    } catch {
      return 0
    }
  }

  function setHidden(element, hidden) {
    if (hidden) element.style.setProperty('display', 'none', 'important')
    else element.style.removeProperty('display')
  }

  function cssEscape(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  }

  function ensureRulesTag() {
    let tag = document.querySelector('style[data-plugin="' + NS + '-rules"]')
    if (tag === null) {
      tag = document.createElement('style')
      tag.dataset.plugin = NS + '-rules'
      document.head.appendChild(tag)
    }
    return tag
  }

  // CSS rules for items React re-renders often (plugin rows, workspace rows).
  // Inline styles can be reset by a render; stylesheet rules cannot.
  function applyRules() {
    try {
      const rules = []
      for (const label of state.hiddenPlugins) {
        const quoted = '"' + cssEscape(label) + '"'
        rules.push('[data-sidebar-scrollport] nav > *:has(button[aria-label=' + quoted + ']){display:none!important}')
        rules.push('[data-sidebar-scrollport] nav button[aria-label=' + quoted + ']{display:none!important}')
      }
      // The old "hide 更多/More" rules are intentionally gone: they hid the
      // native sidebar-foot account/设置 launcher along with the plugin-column
      // overflow control. The bottom Settings entry must always stay visible.
      const order = effectivePluginOrder()
      order.forEach((label, index) => {
        const quoted = '"' + cssEscape(label) + '"'
        rules.push('[data-sidebar-scrollport] nav > *:has(button[aria-label=' + quoted + ']){order:' + index + '!important}')
        rules.push('[data-sidebar-scrollport] nav > button[aria-label=' + quoted + ']{order:' + index + '!important}')
      })
      const hiddenWorkspaces = new Set(state.hiddenWorkspaces)
      let hiddenIndent = null
      for (const row of workspaceRows()) {
        const indent = rowIndent(row)
        if (hiddenIndent !== null && indent > hiddenIndent) {
          rules.push('[data-row-key="' + cssEscape(row.getAttribute('data-row-key')) + '"]{display:none!important}')
          continue
        }
        if (hiddenIndent !== null && indent <= hiddenIndent) hiddenIndent = null
        if (!row.classList.contains('bw-session-row') && hiddenWorkspaces.has(rowLabel(row))) {
          rules.push('[data-row-key="' + cssEscape(row.getAttribute('data-row-key')) + '"]{display:none!important}')
          hiddenIndent = indent
        }
      }
      // Right-sidebar guide cards and tab chips: stylesheet rules survive React
      // re-renders that would strip inline styles.
      const hiddenRightbar = new Set(state.hiddenRightbar)
      if (hiddenRightbar.size > 0) {
        const isHidden = (item) => hiddenRightbar.has(item.label) || hiddenRightbar.has(item.key)
        for (const item of catalog.rightbar) {
          if (!isHidden(item)) continue
          rules.push('[' + item.attr + '="' + cssEscape(item.key) + '"]{display:none!important}')
        }
        for (const item of rightbarItems()) {
          if (!isHidden(item)) continue
          rules.push('[' + item.attr + '="' + cssEscape(item.key) + '"]{display:none!important}')
        }
      }
      const next = rules.join('\n')
      const tag = ensureRulesTag()
      // Rewriting identical textContent still notifies the body MutationObserver
      // and would schedule another tick forever. Only touch it on real changes.
      if (tag.textContent !== next) tag.textContent = next
    } catch {
      /* the inline pass still applies */
    }
  }

  function applyVisibility() {
    let hiddenTabsCount = 0
    let hiddenPluginsCount = 0
    let hiddenRowsCount = 0
    try {
      const hiddenTabs = new Set(state.hiddenTabs)
      for (const button of tabButtons()) {
        const hide = hiddenTabs.has(buttonLabel(button))
        if (hide) hiddenTabsCount += 1
        setHidden(button, hide)
      }
    } catch { /* one broken region must not stop the others */ }

    try {
      const hiddenPlugins = new Set(state.hiddenPlugins)
      for (const button of pluginButtons()) {
        const hide = hiddenPlugins.has(buttonLabel(button))
        if (hide) hiddenPluginsCount += 1
        setHidden(button, hide)
      }
      for (const entry of panelItems()) {
        entry.item.setAttribute('draggable', 'true')
        entry.item.setAttribute('data-dst-drag-label', entry.label)
      }
    } catch { /* one broken region must not stop the others */ }

    try {
      const hiddenWorkspaces = new Set(state.hiddenWorkspaces)
      let hiddenIndent = null
      for (const row of workspaceRows()) {
        const indent = rowIndent(row)
        if (hiddenIndent !== null && indent > hiddenIndent) {
          setHidden(row, true)
          hiddenRowsCount += 1
          continue
        }
        if (hiddenIndent !== null && indent <= hiddenIndent) hiddenIndent = null
        const isSession = row.classList.contains('bw-session-row')
        if (!isSession && hiddenWorkspaces.has(rowLabel(row))) {
          setHidden(row, true)
          hiddenRowsCount += 1
          hiddenIndent = indent
          continue
        }
        setHidden(row, false)
      }
    } catch { /* one broken region must not stop the others */ }
    lastHidden = { tabs: hiddenTabsCount, plugins: hiddenPluginsCount, workspaces: hiddenRowsCount }
    applyRules()
  }

  function isUtilityLabel(label) {
    return label.startsWith('从侧边栏取消固定')
      || label.startsWith('Unpin')
      || /^(展开|收起)\s*\d+\s*个会话$/.test(label)
      || /^(Expand|Collapse)\s+\d+\s+sessions?$/.test(label)
  }

  function scanCatalog() {
    let tabs = []
    let plugins = []
    let workspaces = []
    try {
      tabs = Array.from(new Set(tabButtons().map(buttonLabel).filter(Boolean)))
    } catch { /* leave tabs empty */ }
    try {
      plugins = Array.from(new Set(pluginButtons().map(buttonLabel).filter((label) => label !== '' && label !== '更多' && label !== 'More' && !isUtilityLabel(label))))
    } catch { /* leave plugins empty */ }
    try {
      const seen = new Map()
      for (const row of workspaceRows()) {
        if (row.classList.contains('bw-session-row')) continue
        const label = rowLabel(row)
        if (label === '' || isUtilityLabel(label)) continue
        if (!seen.has(label)) seen.set(label, { label, depth: rowIndent(row) })
      }
      workspaces = Array.from(seen.values()).sort((a, b) => a.depth - b.depth)
    } catch { /* leave workspaces empty */ }
    let rightbar = []
    try {
      const seen = new Set()
      const storedLabels = new Map()
      for (const item of catalog.rightbar) {
        if (item && typeof item.label === 'string' && typeof item.key === 'string'
          && /[\u3400-\u9fff ]/.test(item.label)) {
          storedLabels.set(item.attr + ':' + item.key, item.label)
        }
      }
      for (const item of rightbarItems()) {
        const id = item.attr + ':' + item.key
        if (seen.has(id)) continue
        seen.add(id)
        rightbar.push(item)
      }
      for (const item of rightbarSlotEntries()) {
        const id = item.attr + ':' + item.key
        if (seen.has(id)) continue
        seen.add(id)
        rightbar.push({ ...item, label: storedLabels.get(id) || item.label })
      }
    } catch { /* leave rightbar empty */ }
    const next = {
      tabs, plugins, workspaces, rightbar,
      bottom: Array.isArray(catalog.bottom) ? catalog.bottom : ['设置', '意见反馈', '登录'],
    }
    if (JSON.stringify(next) === JSON.stringify(catalog)) return
    catalog = next
    writeStored(CATALOG_KEY, catalog)
    for (const listener of catalogListeners) {
      try { listener(catalog) } catch { /* a broken subscriber must not break the scan */ }
    }
  }

  /* ------------------------------------------------------------------ CSS */

  const CSS = `
body[${WORKSPACE_ATTR}="collapsed"] [data-sidebar-scrollport] > div { display: none !important; }
body[${PLUGINS_ATTR}="collapsed"] [data-sidebar-scrollport] > nav { display: none !important; }
body[${TABS_ATTR}="hidden"] [data-conversation-tabs] { display: none !important; }
body[${TABS_ATTR}="hidden"] div:has(> [data-conversation-tabs]) { display: none !important; }
body[data-dst-footer="off"] .dst-foot { display: none !important; }
.dst-foot { display: flex; align-items: center; gap: 2px; }
.dst-foot-rail { flex-direction: column; gap: 0; }
.dst-btn {
  display: inline-flex; align-items: center; justify-content: center;
  height: 28px; padding: 0 8px; border: 0; border-radius: 8px;
  background: var(--dsw-alias-button-ghost-active-fill);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px; line-height: 1; white-space: nowrap;
  cursor: pointer; transition: background .15s ease, color .15s ease;
}
.dst-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dst-btn[data-off="true"] { color: var(--dsw-alias-label-tertiary); }
.dst-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dst-card { display: flex; flex-direction: column; gap: 14px; }
.dst-card h3 { margin: 0; font-size: 14px; font-weight: 600; }
.dst-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.dst-row-label { display: flex; flex-direction: column; gap: 2px; }
.dst-row-title { font-size: 13px; color: var(--dsw-alias-label-primary); }
.dst-row-desc { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dst-seg { display: inline-flex; padding: 2px; border-radius: 8px; background: var(--dsw-alias-button-ghost-active-fill); }
.dst-seg button { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12px; padding: 4px 10px; border-radius: 6px; cursor: pointer; }
.dst-seg button[aria-pressed="true"] { background: var(--dsw-alias-interactive-bg-hover-solid); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-soft); }
.dst-check { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.dst-hint { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dst-section { display: flex; flex-direction: column; gap: 6px; border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 10px; }
.dst-section-head { display: flex; align-items: center; justify-content: space-between; }
.dst-section-actions { display: inline-flex; align-items: center; gap: 6px; }
.dst-section-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dst-refresh { border: 0; background: transparent; color: var(--dsw-alias-link); font-size: 12px; cursor: pointer; padding: 2px 6px; border-radius: 4px; transition: background-color 140ms ease, color 140ms ease; }
.dst-refresh:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dst-refresh[data-refresh-state="done"], .lsk-btn[data-refresh-state="done"] { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); animation: dst-refresh-pop 320ms ease; }
@keyframes dst-refresh-pop { 0% { opacity: .5; transform: translateY(-2px); } 60% { opacity: 1; transform: translateY(0); } 100% { opacity: 1; } }
.dst-list { display: flex; flex-direction: column; gap: 2px; max-height: 150px; overflow: auto; }
.dst-list-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-primary); padding: 3px 4px; border-radius: 6px; }
.dst-list-main { display: flex; align-items: center; gap: 8px; flex: 1; cursor: pointer; }
.dst-move { display: inline-flex; gap: 2px; }
.dst-move-btn { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; font-size: 12px; line-height: 1; padding: 2px 5px; border-radius: 4px; }
.dst-move-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dst-list-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dst-reset-row { padding-top: 8px; }
.dst-reset {
  padding: 8px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px;
  background: transparent; color: var(--dsw-alias-label-primary); font-size: 13px; cursor: pointer;
}
.dst-reset:hover { background: var(--dsw-alias-interactive-bg-hover); }
[data-sidebar-scrollport] nav > [data-dst-drag-label] { cursor: grab; }
[data-sidebar-scrollport] nav > [data-dst-drag-label]:active { cursor: grabbing; }
[data-sidebar-scrollport] nav > [data-dst-settings-row] {
  display: flex; align-items: center; gap: 8px; min-height: 32px;
  margin-top: 2px; padding: 5px 12px; box-sizing: border-box;
  border: 0; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-primary); font: inherit; line-height: 22px; text-align: left;
  cursor: pointer;
}
[data-sidebar-scrollport] nav > [data-dst-settings-row]:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dst-list-empty { font-size: 12px; color: var(--dsw-alias-label-tertiary); padding: 2px 4px; }
`

  function injectCss() {
    try {
      const existing = document.querySelector('style[data-plugin="' + NS + '"]')
      if (existing !== null) {
        existing.textContent = CSS
        return
      }
      const tag = document.createElement('style')
      tag.dataset.plugin = NS
      tag.textContent = CSS
      document.head.appendChild(tag)
    } catch {
      /* a missing style tag only costs the folding rules */
    }
  }

  /* ------------------------------------------------------------ components */

  function ToggleButtons(props) {
    const current = useTidyState()
    const wide = props !== null && typeof props === 'object' && props.wide === true
    const workspaceOff = current.workspace === 'collapsed'
    const pluginsOff = current.plugins === 'collapsed'
    const tabsOff = current.convTabs === 'hidden'

    const button = (key, title, off, text, onToggle) => React.createElement('button', {
      key,
      type: 'button',
      className: 'dst-btn',
      title,
      'aria-label': title,
      'aria-pressed': !off,
      'data-off': off ? 'true' : 'false',
      onClick: onToggle,
    }, text)

    return React.createElement('div', { className: wide ? 'dst-foot' : 'dst-foot dst-foot-rail' }, [
      button('workspace', workspaceOff ? '显示工作区' : '隐藏工作区', workspaceOff, '工作区', () => {
        commit({ workspace: workspaceOff ? 'expanded' : 'collapsed' })
      }),
      button('plugins', pluginsOff ? '显示插件栏' : '隐藏插件栏', pluginsOff, '插件', () => {
        commit({ plugins: pluginsOff ? 'expanded' : 'collapsed' })
      }),
      button('tabs', tabsOff ? '显示对话标签' : '隐藏对话标签', tabsOff, '标签', () => {
        commit({ convTabs: tabsOff ? 'shown' : 'hidden' })
      }),
    ])
  }

  function Segmented(props) {
    return React.createElement('div', { className: 'dst-seg', role: 'group', 'aria-label': props.label },
      props.options.map((option) => React.createElement('button', {
        key: option.value,
        type: 'button',
        'aria-pressed': props.value === option.value,
        onClick: () => { props.onChange(option.value) },
      }, option.label)))
  }

  function CheckRow(props) {
    return React.createElement('label', { className: 'dst-check' }, [
      React.createElement(SuiteSwitch, {
        key: 'input', checked: props.checked, onChange: props.onChange,
      }),
      React.createElement('span', { key: 'text' }, props.label),
    ])
  }

  function RefreshButton(props) {
    const [done, setDone] = React.useState(false)
    const timer = React.useRef(null)
    React.useEffect(() => () => clearTimeout(timer.current), [])
    return React.createElement('button', {
      type: 'button', className: props.className || 'dst-refresh', style: props.style,
      'data-refresh-state': done ? 'done' : 'idle',
      title: done ? (props.doneTitle || '已重新扫描列表') : (props.title || '重新扫描当前列表'),
      onClick: (event) => {
        event.stopPropagation()
        try { props.onClick?.() } catch {}
        setDone(true)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setDone(false), 1200)
      },
    }, done ? (props.doneLabel || '已刷新') : (props.label || '刷新'))
  }

  function ListSection(props) {
    const items = props.items
    return React.createElement('div', { className: 'dst-section' }, [
      React.createElement('div', { key: 'head', className: 'dst-section-head' }, [
        React.createElement('span', { key: 'title', className: 'dst-section-title' }, props.title),
        React.createElement('div', { key: 'actions', className: 'dst-section-actions' }, [
          props.hidden && props.hidden.length > 0 && props.onShowAll
            ? React.createElement('button', {
              key: 'all', type: 'button', className: 'dst-refresh',
              onClick: () => { props.onShowAll() },
            }, '全部显示')
            : null,
          React.createElement(RefreshButton, { key: 'refresh', onClick: scanCatalog }),
        ]),
      ]),
      items.length === 0
        ? React.createElement('div', { key: 'empty', className: 'dst-list-empty' }, '暂无可选项')
        : React.createElement('div', { key: 'list', className: 'dst-list' },
          items.map((item) => React.createElement('div', {
            key: item.label,
            className: 'dst-list-item',
            style: { paddingLeft: 4 + (item.depth || 0) * 10 },
          }, [
            React.createElement('label', { key: 'main', className: 'dst-list-main' }, [
              React.createElement(SuiteSwitch, {
                key: 'check', checked: !props.hidden.includes(item.label),
                onChange: (checked) => { props.onToggle(item.label, checked) },
              }),
              React.createElement('span', { key: 'text' }, item.label),
            ]),
            props.onMove
              ? React.createElement('span', { key: 'move', className: 'dst-move' }, [
                React.createElement('button', {
                  key: 'up', type: 'button', className: 'dst-move-btn', 'aria-label': '上移',
                  onClick: (event) => { event.preventDefault(); event.stopPropagation(); props.onMove(item.label, -1) },
                }, '↑'),
                React.createElement('button', {
                  key: 'down', type: 'button', className: 'dst-move-btn', 'aria-label': '下移',
                  onClick: (event) => { event.preventDefault(); event.stopPropagation(); props.onMove(item.label, 1) },
                }, '↓'),
              ])
              : null,
          ]))),
    ])
  }

  const SHOW_HIDE = [
    { value: 'expanded', label: '显示' },
    { value: 'collapsed', label: '隐藏' },
  ]
  const SHOW_HIDE_TABS = [
    { value: 'shown', label: '显示' },
    { value: 'hidden', label: '隐藏' },
  ]

  function toggleHidden(field, label, visible) {
    // The native Settings entry is documented as always visible; never let a
    // runtime toggle (or a stale catalog entry) add it to hiddenBottom.
    if (field === 'hiddenBottom' && label === '设置') return
    const next = new Set(state[field])
    if (visible) next.delete(label)
    else next.add(label)
    if (field === 'hiddenRightbar') {
      const matched = catalog.rightbar.find(item => item.label === label)
      if (matched !== undefined) next.delete(matched.key)
      if (visible) {
        for (const item of catalog.rightbar) {
          if (next.has(item.key)) next.delete(item.key)
        }
      }
    }
    commit({ [field]: Array.from(next) })
  }

  class SettingsBoundary extends React.Component {
    constructor(props) {
      super(props)
      this.state = { message: null }
    }
    static getDerivedStateFromError(error) {
      return { message: error && error.message ? error.message : String(error) }
    }
    render() {
      if (this.state.message !== null) {
        return React.createElement('div', {
          style: { padding: '20px', color: 'var(--dsw-alias-state-error-primary)', fontSize: '13px', whiteSpace: 'pre-wrap', fontFamily: 'monospace' },
        }, '侧边栏设置出错：' + this.state.message)
      }
      return this.props.children
    }
  }

  function SettingsCard() {
    const current = useTidyState()
    const items = useCatalog()
    return React.createElement('div', { className: 'dst-card' }, [
      React.createElement('h3', { key: 'title' }, '界面显示'),
      React.createElement('div', { key: 'ws', className: 'dst-row' }, [
        React.createElement('div', { key: 'label', className: 'dst-row-label' }, [
          React.createElement('span', { key: 't', className: 'dst-row-title' }, '左侧工作区'),
          React.createElement('span', { key: 'd', className: 'dst-row-desc' }, '整块显示 / 隐藏'),
        ]),
        React.createElement(Segmented, {
          key: 'seg', label: '左侧工作区', value: current.workspace, options: SHOW_HIDE,
          onChange: (value) => { commit({ workspace: value }) },
        }),
      ]),
      React.createElement('div', { key: 'pl', className: 'dst-row' }, [
        React.createElement('div', { key: 'label', className: 'dst-row-label' }, [
          React.createElement('span', { key: 't', className: 'dst-row-title' }, '左侧插件栏'),
          React.createElement('span', { key: 'd', className: 'dst-row-desc' }, '整块显示 / 隐藏'),
        ]),
        React.createElement(Segmented, {
          key: 'seg', label: '左侧插件栏', value: current.plugins, options: SHOW_HIDE,
          onChange: (value) => { commit({ plugins: value }) },
        }),
      ]),
      React.createElement('div', { key: 'tabs', className: 'dst-row' }, [
        React.createElement('div', { key: 'label', className: 'dst-row-label' }, [
          React.createElement('span', { key: 't', className: 'dst-row-title' }, '对话顶部标签'),
          React.createElement('span', { key: 'd', className: 'dst-row-desc' }, '整块显示 / 隐藏'),
        ]),
        React.createElement(Segmented, {
          key: 'seg', label: '对话顶部标签', value: current.convTabs, options: SHOW_HIDE_TABS,
          onChange: (value) => { commit({ convTabs: value }) },
        }),
      ]),
      React.createElement(ListSection, {
        key: 'tabs-list', title: '逐项：对话标签',
        items: items.tabs.map((label) => ({ label, depth: 0 })),
        hidden: current.hiddenTabs,
        onToggle: (label, visible) => { toggleHidden('hiddenTabs', label, visible) },
        onShowAll: () => { commit({ hiddenTabs: [] }) },
      }),
      React.createElement(ListSection, {
        key: 'rightbar-list', title: '逐项：右侧边栏（指南卡片 / 标签页）',
        items: items.rightbar.map((item) => ({ label: item.label, depth: 0 })),
        hidden: items.rightbar
          .filter((item) => current.hiddenRightbar.includes(item.label) || current.hiddenRightbar.includes(item.key))
          .map((item) => item.label),
        onToggle: (label, visible) => { toggleHidden('hiddenRightbar', label, visible) },
        onShowAll: () => { commit({ hiddenRightbar: [] }) },
      }),
      React.createElement(ListSection, {
        key: 'plugins-list', title: '逐项：插件栏（上方那个「更多」在这里）',
        items: items.plugins.map((label) => ({ label, depth: 0 })),
        hidden: current.hiddenPlugins,
        onToggle: (label, visible) => { toggleHidden('hiddenPlugins', label, visible) },
        onShowAll: () => { commit({ hiddenPlugins: [] }) },
        onMove: (label, delta) => { movePlugin(label, delta) },
      }),
      React.createElement(ListSection, {
        key: 'workspaces-list', title: '逐项：工作区',
        items: items.workspaces.map((item) => ({ label: item.label, depth: item.depth / 12 })),
        hidden: current.hiddenWorkspaces,
        onToggle: (label, visible) => { toggleHidden('hiddenWorkspaces', label, visible) },
        onShowAll: () => { commit({ hiddenWorkspaces: [] }) },
      }),
      React.createElement(ListSection, {
        key: 'bottom-list', title: '逐项：底部「更多」菜单（设置始终显示，不可隐藏）',
        items: items.bottom.filter((label) => label !== '设置').map((label) => ({ label, depth: 0 })),
        hidden: current.hiddenBottom,
        onToggle: (label, visible) => { toggleHidden('hiddenBottom', label, visible) },
        onShowAll: () => { commit({ hiddenBottom: [] }) },
      }),
      React.createElement(CheckRow, {
        key: 'remember', checked: current.remember, label: '记住上次的显示 / 隐藏状态',
        onChange: (value) => { commit({ remember: value }) },
      }),
      React.createElement(CheckRow, {
        key: 'footer', checked: current.showFooter, label: '在侧边栏底部显示快捷按钮',
        onChange: (value) => { commit({ showFooter: value }) },
      }),
      React.createElement('p', { key: 'hint', className: 'dst-hint' },
        '整块开关 + 逐项勾选。取消勾选即隐藏，重新勾选或点「全部显示」即可恢复。底部「更多」/ 设置入口始终保持可见。任何时候按 Ctrl + , 都能打开设置。'),
      React.createElement('div', { key: 'reset-row', className: 'dst-reset-row' }, [
        React.createElement('button', {
          key: 'reset', type: 'button', className: 'dst-reset',
          onClick: () => {
            commit({
              workspace: 'expanded', plugins: 'expanded', convTabs: 'shown',
              hiddenTabs: [], hiddenPlugins: [], hiddenWorkspaces: [], hiddenBottom: [], pluginOrder: [],
              showFooter: true,
            })
          },
        }, '恢复默认（全部显示，保留底部设置入口）'),
      ]),
    ])
  }

  /* -------------------------------------------- bottom "更多" account menu */

  function canonicalBottomLabel(text) {
    const raw = String(text || '').trim()
    if (/^设置|^Settings/.test(raw)) return '设置'
    if (/意见反馈|反馈|Feedback|Contact/i.test(raw)) return '意见反馈'
    if (/退出登录|Sign ?out|Log ?out/i.test(raw)) return '退出登录'
    if (/登录|Sign ?in|Log ?in/i.test(raw)) return '登录'
    return raw
  }

  function nearestPopup(element) {
    let node = element
    for (let i = 0; i < 7 && node !== null && node !== undefined; i += 1) {
      let style
      try { style = getComputedStyle(node) } catch { return null }
      if (style !== null && (style.position === 'fixed' || style.position === 'absolute')) return node
      node = node.parentElement
    }
    return null
  }

  function looksLikeAccountMenu(items) {
    const labels = items.map((item) => (item.textContent || '').trim())
    return labels.some((label) => /意见反馈|反馈|Feedback|Contact|登录|退出登录|Sign ?in|Sign ?out|Log ?in|Log ?out/i.test(label))
  }

  function findAccountMenuItems() {
    const menus = Array.from(document.querySelectorAll('[role="menu"]'))
    for (const menu of menus) {
      let items = Array.from(menu.querySelectorAll('[role="menuitem"]'))
      if (items.length === 0) items = Array.from(menu.querySelectorAll('button'))
      if (looksLikeAccountMenu(items)) return items
    }
    // Fallback when the primitive does not expose menu roles: match by label
    // inside a positioned popup, excluding the sidebar and our injected row.
    const candidates = []
    const selector = 'button, [role="menuitem"], [role="button"], a, li'
    for (const element of Array.from(document.querySelectorAll(selector))) {
      const label = canonicalBottomLabel(element.textContent)
      if (label !== '设置' && label !== '意见反馈' && label !== '登录' && label !== '退出登录') continue
      if (element.closest('[data-sidebar-scrollport]') !== null) continue
      if (element.closest('[data-dst-settings-row]') !== null) continue
      if (nearestPopup(element) === null) continue
      candidates.push(element)
    }
    if (!looksLikeAccountMenu(candidates)) return []
    return candidates
  }

  function accountMenuMaybeOpen() {
    const trigger = findAccountTrigger()
    if (trigger !== null) return trigger.getAttribute('aria-expanded') === 'true'
    return document.querySelector('[role="menu"]') !== null
  }

  function applyBottomMenu() {
    if (!accountMenuMaybeOpen()) return
    const items = findAccountMenuItems()
    if (items.length === 0) return
    const hidden = new Set(state.hiddenBottom)
    for (const item of items) {
      const label = canonicalBottomLabel(item.textContent)
      item.style.display = label !== '设置' && hidden.has(label) ? 'none' : ''
    }
  }

  function scanBottomMenu() {
    if (!accountMenuMaybeOpen()) return
    const items = findAccountMenuItems()
    if (items.length === 0) return
    const labels = Array.from(new Set(items.map((item) => canonicalBottomLabel(item.textContent)).filter(Boolean)))
    if (labels.length === 0 || JSON.stringify(labels) === JSON.stringify(catalog.bottom)) return
    catalog = { ...catalog, bottom: labels }
    writeStored(CATALOG_KEY, catalog)
    for (const listener of catalogListeners) {
      try { listener(catalog) } catch { /* a broken subscriber must not break the scan */ }
    }
  }

  function findAccountTrigger() {
    if (accountTriggerEl !== null && accountTriggerEl.isConnected) return accountTriggerEl
    const buttons = document.querySelectorAll('button[aria-haspopup="menu"]')
    for (const button of buttons) {
      if (button.closest('[data-sidebar-scrollport]') !== null) continue
      const rect = button.getBoundingClientRect()
      if (rect.width === 0 || rect.left > 480) continue
      const text = (button.textContent || '').trim()
      const aria = button.getAttribute('aria-label') || ''
      if (/更多|菜单|设置|More|Menu|Settings/i.test(text) || /更多|菜单|设置|More|Menu|Settings/i.test(aria)) {
        accountTriggerEl = button
        return button
      }
    }
    return null
  }

  function applyMoreTrigger() {
    try {
      const trigger = findAccountTrigger()
      if (trigger === null) return
      const row = trigger.closest('[class*="triggerRow"]')
      const target = row !== null ? row : trigger
      // Never hide DSH's native bottom account menu: that is where Settings
      // lives now that the injected top gear has been removed.
      target.style.display = ''
    } catch { /* best-effort */ }
  }

  /** Remove the legacy top gear a previous build injected next to 新会话. */
  function removeLegacyGear() {
    for (const el of Array.from(document.querySelectorAll('[data-dst-gear-version], .dst-gear'))) {
      try { el.remove() } catch { /* already gone */ }
    }
  }

  /** Clear an inline display:none an older build left on the native bottom trigger row. */
  function restoreNativeTriggers() {
    try {
      for (const el of Array.from(document.querySelectorAll('[class*="triggerRow"]'))) {
        if (el.style.display === 'none') el.style.display = ''
      }
    } catch { /* best-effort */ }
  }


  function runTick() {
    removeLegacyGear()
    restoreNativeTriggers()
    applyVisibility()
    scanCatalog()
    applyMoreTrigger()
    applyBottomMenu()
    scanBottomMenu()
  }

  /* ---------------------------------------------------------------- apply */

  function apply(ctx) {
    injectCss()
    paint()
    runTick()
    try {
      localStorage.removeItem('dsh-sidebar-tidy:debug')
      localStorage.removeItem('dsh-sidebar-tidy:dsdebug')
    } catch { /* clear old diagnostic keys */ }

    // Re-apply after the sidebar or tab strip re-renders, and periodically in
    // case a React render resets an inline display we set.
    let timer
    let observer = null
    let interval = null
    // MutationObserver callbacks run at the microtask checkpoint, before the
    // browser paints. Re-hiding synchronously there stops hidden bottom-menu
    // rows from flashing for the 250ms debounce window.
    let hiding = false
    const hideBeforePaint = () => {
      if (hiding) return
      hiding = true
      try { applyBottomMenu() } catch {}
      try { applyVisibility() } catch {}
      hiding = false
    }
    const schedule = () => {
      hideBeforePaint()
      clearTimeout(timer)
      timer = setTimeout(runTick, 250)
    }
    try {
      observer = new MutationObserver(schedule)
      observer.observe(document.body, {
        childList: true, subtree: true,
        attributes: true, attributeFilter: ['aria-expanded', 'style', 'class'],
      })
      interval = setInterval(runTick, 1500)
    } catch {
      /* visibility still applies on the next commit */
    }
    const disposeDrag = setupDragReorder()
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => () => {
        if (observer !== null) observer.disconnect()
        if (interval !== null) clearInterval(interval)
        clearTimeout(timer)
        disposeDrag()
      }, 'sidebar-tidy: observers and drag listeners')
    }

    const slots = ctx !== null && typeof ctx === 'object' ? ctx.slots : undefined
    if (slots === undefined || slots === null) return

    rightbarSlotEntries = () => {
      const out = []
      // The tab registry is the exact source of the guide cards' visible titles
      // ("工作区文件", "上下文", "新建终端", ...), available even when the right
      // sidebar is closed. DOM `data-sidebar-right-guide-entry` uses `kind`.
      try {
        const boxes = ctx.sidebarRightTabs?.guide?.()
        if (Array.isArray(boxes)) {
          for (const box of boxes) {
            const key = box?.kind
            let label = ''
            try { label = typeof box.title === 'function' ? String(box.title()) : String(box.title ?? '') } catch {}
            if (typeof key === 'string' && key !== '' && label !== '' && !isUtilityLabel(label)) {
              out.push({ label, key, attr: 'data-sidebar-right-guide-entry' })
            }
          }
        }
      } catch {}
      const isRawLabel = (value, key) => value === '' || value === key
        || (value.startsWith('@') && !/[\u3400-\u9fff]/.test(value))
        || (/^[a-z0-9][a-z0-9._/-]*$/i.test(value) && value.includes('/') && !/[\u3400-\u9fff]/.test(value))
      const localeTitle = (namespace) => {
        let t = null
        try { t = typeof namespace === 'string' ? ctx.locale?.bind?.(namespace) : null } catch {}
        if (typeof t !== 'function') return ''
        for (const candidate of ['meta.title', 'title', 'guide.title', 'guideTitle', 'label', 'name', 'nav', 'titleShort']) {
          try {
            const value = String(t(candidate) ?? '')
            if (value !== '' && value !== candidate && !isRawLabel(value, candidate)) return value
          } catch {}
        }
        return ''
      }
      for (const [slot, attr] of [
        ['sidebar.right.pane.tab', 'data-sidebar-right-tab'],
      ]) {
        for (const entry of slots.entries(slot)) {
          const key = entry?.options?.key
          if (typeof key !== 'string' || key === '' || key.includes(':')) continue
          let label = ''
          try {
            label = typeof entry.options.label === 'function' ? String(entry.options.label()) : String(entry.options.label ?? '')
          } catch {}
          if (isRawLabel(label, key)) label = localeTitle(entry?.options?.locale) || key
          if (label === '' || isUtilityLabel(label) || isRawLabel(label, key)) continue
          out.push({ label, key, attr })
        }
      }
      return out
    }

    const safe = (tag, fn) => {
      try { fn() } catch (error) {
        console.warn('[' + NS + '] ' + tag + ' failed: ' + (error && error.message ? error.message : String(error)))
      }
    }

    safe('footer action', () => {
      try { ctx.sidebarRightTabs?.subscribe?.(() => scanCatalog()) } catch {}
      slots.inject('sidebar.footer.action', () => slots.register({
        name: 'sidebar.footer.action',
        id: 'sidebar-tidy',
        order: 40,
        label: 'Sidebar tidy',
      }, ToggleButtons))
    })

    if (suite && typeof suite.registerSettingsTab === 'function') {
          const disposeSettingsTab = suite.registerSettingsTab({
            id: 'sidebar',
            order: 10,
            label: () => '侧边栏与显隐',
            render: () => React.createElement(SettingsBoundary, null,
              React.createElement(SettingsCard),
              suite.GroupedSettings ? React.createElement(suite.GroupedSettings, { tab: 'sidebar' }) : null,
            ),
          })
      ctx.effect(() => disposeSettingsTab, 'sidebar-tidy: settings tab')
    }
  }

    exports.apply = apply
    exports.inject = ['slots', 'locale', 'sidebarRightTabs']
  return module.exports
    }
    features.push(['sidebar-tidy', make_sidebar_tidy])

    // ==================== 域 2：对话标签页管理 ====================
    // ---- feature: renameable and reorderable conversation View tabs ----
    function make_conversation_tabs(require, suite) {
      const React = require('react')
      const h = React.createElement
      const { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } = React

      const NS = 'dsh-conversation-tabs'
      const STORAGE_KEY = 'dsh-conversation-tabs:v1'
      const REFRESH_ID = '__local-suite-tabs-refresh__'
      /** DSH always renders the chat view first (FIXED_VIEW_ID in view-pins.ts). */
      const FIXED_TAB_ID = 'chat'

      const dictionaries = {
        zh: {
          menu: '管理标签页…',
          title: '管理会话标签页',
          hint: '改名会立即生效；留空或输入与默认名称相同的文字即可恢复默认。',
          empty: '暂无可管理的标签页',
          reset: '恢复默认',
          close: '完成',
          resetHint: '清除当前生效范围保存的标签名称与顺序',
          fixedHint: '固定标签',
          fixedLabel: '固定标签，保持首位',
          nameHint: '标签名称',
          scopeLabel: '生效范围',
          scopeCurrent: '当前会话',
          scopeGlobal: '全局',
          scopeHint: '两种范围互斥，同时只有一种生效；切换范围会立即应用该范围保存的名称与顺序。',
          moveUp: '上移标签页',
          moveDown: '下移标签页',
          dragHint: '拖动调整标签页顺序',
          moveHelp: '用 ↑ / ↓ 或拖动 ⠿ 调整顺序；「对话」固定首位。',
        },
        en: {
          menu: 'Manage tabs…',
          title: 'Manage conversation tabs',
          hint: 'Renames apply immediately; clear the field or type the original name to restore the default.',
          empty: 'No tabs to manage yet',
          reset: 'Restore defaults',
          close: 'Done',
          resetHint: 'Clear names and order saved for the active scope',
          fixedHint: 'Pinned tab',
          fixedLabel: 'Pinned tab, stays first',
          nameHint: 'Tab name',
          scopeLabel: 'Effective scope',
          scopeCurrent: 'This session',
          scopeGlobal: 'Global',
          scopeHint: 'The two scopes are mutually exclusive: only one takes effect at a time; switching applies that scope’s saved names and order.',
          moveUp: 'Move tab up',
          moveDown: 'Move tab down',
          dragHint: 'Drag to reorder tabs',
          moveHelp: 'Use ↑ / ↓ or drag ⠿ to reorder; Chat stays first.',
        },
      }

      function emptyLayout() { return { labels: {}, sequence: [] } }
      function normalizeLayout(raw) {
        const value = raw !== null && typeof raw === 'object' ? raw : {}
        return {
          labels: value.labels !== null && typeof value.labels === 'object' ? { ...value.labels } : {},
          sequence: Array.isArray(value.sequence) ? value.sequence.filter(id => typeof id === 'string') : [],
        }
      }
      function readConfig() {
        try {
          const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
          const value = raw !== null && typeof raw === 'object' ? raw : {}
          // v1 stored a single global `labels` map; keep those names after upgrade.
          const legacyLabels = value.labels !== null && typeof value.labels === 'object' ? { ...value.labels } : {}
          const current = {}
          if (value.current !== null && typeof value.current === 'object') {
            for (const [id, layout] of Object.entries(value.current)) current[id] = normalizeLayout(layout)
          }
          return {
            scope: value.scope === 'current' ? 'current' : 'global',
            global: normalizeLayout(value.global?.labels || value.global?.sequence ? value.global : { labels: legacyLabels }),
            current,
          }
        } catch {
          return { scope: 'global', global: emptyLayout(), current: {} }
        }
      }

      let config = readConfig()
      let managerState = { open: false, scope: config.scope }
      let tabsSnapshot = []
      const managerListeners = new Set()
      const tabsListeners = new Set()
      /**
       * Slot entries are patched in place because DSH has no option-patch API.
       * Per entry we remember the native label (thunk or string, so it keeps
       * following the active locale) and native order, plus the value we last
       * wrote ourselves. If someone else changes an option, the new value
       * becomes the native baseline instead of being overwritten with a stale one.
       * DSH's list slots sort entries by `order`, so patching order and
       * triggering a slot refresh reorders the tab strip without a DOM hack.
       */
      const baselines = new WeakMap()

      function emit(set) {
        for (const listener of [...set]) {
          try { listener() } catch {}
        }
      }
      function subscribeManager(listener) { managerListeners.add(listener); return () => managerListeners.delete(listener) }
      function getManager() { return managerState }
      function subscribeTabs(listener) { tabsListeners.add(listener); return () => tabsListeners.delete(listener) }
      function getTabs() { return tabsSnapshot }
      function publishManager(patch) {
        managerState = { ...managerState, ...patch }
        emit(managerListeners)
      }

      function viewEntries(slots) {
        return slots.entries('conversation.view')
          .filter(entry => entry !== null && typeof entry === 'object'
            && typeof entry.options?.id === 'string' && entry.options.id !== REFRESH_ID)
      }
      function resolveLabelValue(label, fallback) {
        try {
          if (typeof label === 'function') return label()
          if (typeof label === 'string') return label
        } catch {}
        return fallback ?? ''
      }
      function resolveLabel(entry) {
        return resolveLabelValue(entry.options?.label, entry.options?.id)
      }
      function nativeLabelText(id, slots) {
        const entry = viewEntries(slots).find(item => item.options.id === id)
        const baseline = entry ? baselines.get(entry) : undefined
        return baseline ? resolveLabelValue(baseline.native, id) : ''
      }
      function currentSessionId(ctx) {
        try {
          const byId = ctx?.sessions?.list?.getSnapshot?.()?.byId ?? {}
          return Object.keys(byId).find(id => (byId[id]?.retainedBy?.mainView ?? 0) > 0) ?? ''
        } catch {
          return ''
        }
      }
      function activeLayout(sessionId) {
        if (config.scope === 'global') return config.global
        if (config.current[sessionId] === undefined) config.current[sessionId] = emptyLayout()
        return config.current[sessionId]
      }
      function canonicalSequence(slots, layout) {
        const entries = viewEntries(slots)
        const nativeOrderOf = (entry) => {
          const baseline = baselines.get(entry)
          return baseline?.nativeOrder ?? entry.options.order ?? 0
        }
        const ids = entries
          .slice()
          .sort((a, b) => nativeOrderOf(a) - nativeOrderOf(b))
          .map(entry => entry.options.id)
        const result = []
        const push = (id) => { if (ids.includes(id) && !result.includes(id)) result.push(id) }
        push(FIXED_TAB_ID)
        for (const id of layout?.sequence ?? []) push(id)
        for (const id of ids) push(id)
        return result
      }

      /** Trigger DSH's own batched slot refresh with a synchronous register/dispose. */
      function refreshView(slots) {
        try {
          const dispose = slots.register({
            name: 'conversation.view',
            id: REFRESH_ID,
            order: Number.MAX_SAFE_INTEGER,
            label: '',
          }, () => null)
          dispose()
        } catch (error) {
          console.error('[dsh-conversation-tabs] slot refresh failed', error)
        }
      }

      /**
       * Undo every label and order this instance wrote. Without it a hot reload
       * or a disable/enable cycle would clone a fresh baseline from our own
       * custom values and treat them as the host's native ones forever.
       */
      function restoreNativeLabels(slots) {
        let changed = false
        for (const entry of viewEntries(slots)) {
          const baseline = baselines.get(entry)
          if (baseline === undefined) continue
          if (entry.options.label !== baseline.applied) continue
          if (entry.options.label !== baseline.native) {
            entry.options.label = baseline.native
            changed = true
          }
          if (baseline.nativeOrder !== undefined && entry.options.order !== baseline.nativeOrder) {
            entry.options.order = baseline.nativeOrder
            changed = true
          }
          baseline.applied = baseline.native
          baseline.appliedOrder = baseline.nativeOrder
        }
        if (changed) refreshView(slots)
      }

      function applyConfig(slots, ctx) {
        const entries = viewEntries(slots)
        const layout = activeLayout(currentSessionId(ctx))
        const sequence = canonicalSequence(slots, layout)
        let changed = false
        sequence.forEach((id, index) => {
          const entry = entries.find(item => item.options.id === id)
          if (entry === undefined) return
          let baseline = baselines.get(entry)
          if (baseline === undefined) {
            baseline = { native: entry.options.label, applied: undefined, nativeOrder: entry.options.order, appliedOrder: undefined }
            baselines.set(entry, baseline)
          } else if (entry.options.label !== baseline.applied) {
            baseline.native = entry.options.label
          }
          const nativeText = resolveLabelValue(baseline.native, id)
          const custom = layout.labels?.[id]
          const hasCustom = typeof custom === 'string' && custom.length > 0 && custom !== nativeText
          const desiredLabel = hasCustom ? custom : baseline.native
          if (entry.options.label !== desiredLabel) {
            entry.options.label = desiredLabel
            changed = true
          }
          const desiredOrder = index * 10
          if (entry.options.order !== desiredOrder) {
            entry.options.order = desiredOrder
            changed = true
          }
          baseline.applied = desiredLabel
          baseline.appliedOrder = desiredOrder
        })
        if (changed) refreshView(slots)
        tabsSnapshot = entries
          .slice()
          .sort((a, b) => (a.options.order ?? 0) - (b.options.order ?? 0))
          .map(entry => ({ id: entry.options.id, label: resolveLabel(entry) }))
        publishManager({ scope: config.scope })
        emit(tabsListeners)
      }

      function saveConfig(next, slots, ctx) {
        config = next
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(config)) } catch {}
        applyConfig(slots, ctx)
      }
      function renameTab(id, label, slots, ctx) {
        const cleaned = String(label ?? '').trim()
        const layout = activeLayout(currentSessionId(ctx))
        const labels = { ...(layout.labels ?? {}) }
        if (cleaned.length === 0 || cleaned === nativeLabelText(id, slots)) delete labels[id]
        else labels[id] = cleaned
        layout.labels = labels
        saveConfig(config, slots, ctx)
      }
      function moveTab(id, delta, slots, ctx) {
        const layout = activeLayout(currentSessionId(ctx))
        const sequence = canonicalSequence(slots, layout)
        const index = sequence.indexOf(id)
        const nextIndex = index + delta
        if (index < 1 || nextIndex < 1 || nextIndex >= sequence.length) return
        const [item] = sequence.splice(index, 1)
        sequence.splice(nextIndex, 0, item)
        layout.sequence = sequence
        saveConfig(config, slots, ctx)
      }
      function reorderTab(fromId, toId, slots, ctx) {
        if (fromId === toId || fromId === FIXED_TAB_ID || toId === FIXED_TAB_ID) return
        const layout = activeLayout(currentSessionId(ctx))
        const sequence = canonicalSequence(slots, layout)
        const from = sequence.indexOf(fromId)
        const to = sequence.indexOf(toId)
        if (from < 1 || to < 1) return
        const [item] = sequence.splice(from, 1)
        sequence.splice(to, 0, item)
        layout.sequence = sequence
        saveConfig(config, slots, ctx)
      }
      function commitSequence(sequence, slots, ctx) {
        const layout = activeLayout(currentSessionId(ctx))
        layout.sequence = sequence.filter(id => id !== FIXED_TAB_ID)
        saveConfig(config, slots, ctx)
      }
      function setScope(scope, slots, ctx) {
        config.scope = scope === 'current' ? 'current' : 'global'
        saveConfig(config, slots, ctx)
      }
      function resetAll(slots, ctx) {
        const layout = activeLayout(currentSessionId(ctx))
        layout.labels = {}
        layout.sequence = []
        saveConfig(config, slots, ctx)
      }

      const menuButtonStyle = {
        display: 'flex', alignItems: 'center', width: '100%', boxSizing: 'border-box',
        padding: '6px 10px', border: 0, borderRadius: 'var(--dsw-radius-xs)',
        background: 'transparent', color: 'var(--dsw-alias-label-primary)',
        font: 'inherit', fontSize: 12, textAlign: 'left', cursor: 'pointer',
      }
      const smallButtonStyle = {
        padding: '2px 8px', border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-xs)', background: 'transparent',
        color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 12,
        cursor: 'pointer',
      }
      const inputStyle = {
        flex: 1, minWidth: 0, padding: '4px 8px', boxSizing: 'border-box',
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
        background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
        font: 'inherit', fontSize: 12,
      }
      const scopeButtonStyle = (active) => ({
        flex: 1, padding: '5px 10px', fontSize: 12, font: 'inherit', cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
        background: active ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
        color: active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
      })

      function TabsManagerRow({ t }) {
        return h('button', {
          type: 'button', role: 'menuitem', style: menuButtonStyle,
          onClick: (event) => { event.stopPropagation(); publishManager({ open: true }) },
        }, t('menu'))
      }

      function TabsManagerOverlay({ t, slots, ctx }) {
        const manager = useSyncExternalStore(subscribeManager, getManager, getManager)
        const tabs = useSyncExternalStore(subscribeTabs, getTabs, getTabs)
        const [drafts, setDrafts] = useState({})
        const draftsRef = useRef({})
        draftsRef.current = drafts
        const [drag, setDrag] = useState(null)
        const dragRef = useRef(null)
        dragRef.current = drag
        // The last host label seen per tab id. Drafts are reset only for tabs
        // whose host label really changed, so an unrelated slot refresh (another
        // view registering) no longer wipes text the user is still typing.
        const seenLabelsRef = useRef(new Map())
        const dialogRef = useRef(null)
        useEffect(() => {
          const seen = seenLabelsRef.current
          const next = {}
          for (const tab of tabs) {
            const previous = seen.get(tab.id)
            const held = draftsRef.current[tab.id]
            next[tab.id] = previous !== undefined && previous === tab.label && typeof held === 'string'
              ? held : tab.label
            seen.set(tab.id, tab.label)
          }
          for (const id of Array.from(seen.keys())) {
            if (!tabs.some(tab => tab.id === id)) seen.delete(id)
          }
          setDrafts(next)
        }, [tabs])
        useEffect(() => {
          if (!manager.open) return undefined
          const previous = document.activeElement
          const dialog = dialogRef.current
          const first = dialog ? dialog.querySelector('[data-autofocus], input, button') : null
          if (first instanceof HTMLElement) first.focus()
          else dialog?.focus()
          // Listen on the document: the dialog can lose focus to <body> after a
          // row re-renders, and Escape / the Tab trap must keep working.
          const onKeyDown = (event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              publishManager({ open: false })
              return
            }
            if (event.key !== 'Tab') return
            const dialog = dialogRef.current
            if (dialog === null) return
            const nodes = Array.from(dialog.querySelectorAll('input, button:not([disabled]), [tabindex="0"]'))
              .filter((node) => node instanceof HTMLElement && node.tabIndex >= 0)
            if (nodes.length === 0) { event.preventDefault(); return }
            const firstNode = nodes[0]
            const lastNode = nodes[nodes.length - 1]
            const active = document.activeElement
            if (event.shiftKey && (active === firstNode || active === dialog)) {
              event.preventDefault(); lastNode.focus()
            } else if (!event.shiftKey && active === lastNode) {
              event.preventDefault(); firstNode.focus()
            }
          }
          document.addEventListener('keydown', onKeyDown, true)
          return () => {
            document.removeEventListener('keydown', onKeyDown, true)
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
          }
        }, [manager.open])
        const tabById = new Map(tabs.map(tab => [tab.id, tab]))
        const visibleTabs = (drag?.order ?? tabs.map(tab => tab.id))
          .map(id => tabById.get(id)).filter(Boolean)
        const visibleKey = visibleTabs.map(tab => tab.id).join('|')
        const rowRectsRef = useRef(new Map())
        // FLIP: rows that changed position slide smoothly to their new slot
        // instead of snapping when the preview order changes during a drag.
        useLayoutEffect(() => {
          const previous = rowRectsRef.current
          const next = new Map()
          const rows = dialogRef.current?.querySelectorAll('[data-tabs-row]') ?? []
          for (const row of rows) {
            const id = row.getAttribute('data-tabs-row')
            const top = row.getBoundingClientRect().top
            next.set(id, top)
            const delta = previous.get(id) - top
            if (!Number.isFinite(delta) || Math.abs(delta) < 1) continue
            row.style.transition = 'none'
            row.style.transform = 'translateY(' + delta + 'px)'
            row.getBoundingClientRect()
            requestAnimationFrame(() => {
              row.style.transition = 'transform 180ms cubic-bezier(.2,.8,.2,1), box-shadow 180ms ease, background-color 180ms ease, border-color 180ms ease'
              row.style.transform = ''
            })
          }
          rowRectsRef.current = next
        }, [visibleKey])
        if (!manager.open) return null

        const commit = (id) => {
          const next = draftsRef.current[id] ?? ''
          renameTab(id, next, slots, ctx)
        }
        const scope = manager.scope === 'current' ? 'current' : 'global'

        return h('div', {
          style: {
            position: 'fixed', inset: 0, zIndex: 2147483001,
            background: 'var(--dsw-alias-bg-mask-1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          },
          onClick: () => publishManager({ open: false }),
        }, h('div', {
          ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': 'true',
          'aria-label': t('title'),
          onClick: (event) => event.stopPropagation(),
          style: {
            width: 'min(480px, calc(100vw - 32px))', maxHeight: 'min(680px, calc(100vh - 64px))',
            overflow: 'auto', boxSizing: 'border-box', padding: 18,
            borderRadius: 'var(--dsw-radius-lg)', border: '1px solid var(--dsw-alias-border-l2)',
            background: 'var(--dsw-alias-bg-overlay)', color: 'var(--dsw-alias-label-primary)',
            boxShadow: 'var(--dsw-elevation-prominent)', fontFamily: 'var(--dsw-font-family)',
          },
        }, [
          h('div', { key: 'title', style: { fontSize: 15, fontWeight: 600, marginBottom: 6 } }, t('title')),
          h('div', { key: 'hint', style: { fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)', marginBottom: 12 } }, t('hint')),
          h('div', { key: 'scope', role: 'group', 'aria-label': t('scopeLabel'), style: { display: 'flex', gap: 6, marginBottom: 6 } }, [
            h('button', {
              key: 'current', type: 'button', 'data-tabs-scope': 'current',
              'aria-pressed': scope === 'current', style: scopeButtonStyle(scope === 'current'),
              onClick: () => setScope('current', slots, ctx),
            }, t('scopeCurrent')),
            h('button', {
              key: 'global', type: 'button', 'data-tabs-scope': 'global',
              'aria-pressed': scope === 'global', style: scopeButtonStyle(scope === 'global'),
              onClick: () => setScope('global', slots, ctx),
            }, t('scopeGlobal')),
          ]),
          h('div', { key: 'scopeHint', style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', marginBottom: 8 } }, t('scopeHint')),
          h('div', { key: 'moveHelp', style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', marginBottom: 12 } }, t('moveHelp')),
            visibleTabs.length === 0
              ? h('div', { key: 'empty', style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('empty'))
              : h('div', { key: 'rows', style: { display: 'flex', flexDirection: 'column', gap: 6, position: 'relative' } },
                visibleTabs.map((tab, index) => {
                  const isFixed = tab.id === FIXED_TAB_ID
                  const isDragged = drag?.active === true && drag?.from === tab.id
                  const beginDrag = (event) => {
                    if (isFixed || event.button !== 0) return
                    if (event.target.closest && event.target.closest('input, button')) return
                    event.preventDefault()
                    const from = tab.id
                    const startY = event.clientY
                    let current = dragRef.current?.order ?? tabs.map(item => item.id)
                    const onMove = (e) => {
                      const start = dragRef.current
                      const active = (start?.active === true) || Math.abs(e.clientY - startY) >= 6
                      if (!active) return
                      const hit = document.elementFromPoint(e.clientX, e.clientY)
                      const row = hit && typeof hit.closest === 'function' ? hit.closest('[data-tabs-row]') : null
                      const over = row?.getAttribute('data-tabs-row')
                      const rect = row?.getBoundingClientRect?.()
                      const after = rect ? e.clientY > rect.top + rect.height / 2 : false
                      const base = start?.order ?? tabs.map(item => item.id)
                      const fromIndex = base.indexOf(from)
                      let targetIndex = over && over !== from ? base.indexOf(over) + (after ? 1 : 0) : fromIndex
                      targetIndex = Math.max(1, Math.min(base.length - 1, targetIndex))
                      let next = base
                      if (targetIndex !== fromIndex) {
                        next = base.slice()
                        const [item] = next.splice(fromIndex, 1)
                        next.splice(targetIndex, 0, item)
                      }
                      setDrag({ from, active: true, over: over ?? null, order: next })
                    }
                    const onUp = (e) => {
                      document.removeEventListener('pointermove', onMove)
                      document.removeEventListener('pointerup', onUp)
                      document.removeEventListener('pointercancel', onUp)
                      const state = dragRef.current
                      setDrag(null)
                      if (state?.active === true && state.order.join('|') !== current.join('|')) {
                        commitSequence(state.order, slots, ctx)
                      }
                    }
                    document.addEventListener('pointermove', onMove)
                    document.addEventListener('pointerup', onUp)
                    document.addEventListener('pointercancel', onUp)
                  }
                  return h('div', {
                    key: tab.id,
                    'data-tabs-row': tab.id,
                    'data-tabs-dragging': isDragged ? 'true' : 'false',
                    style: {
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: 6, borderRadius: 'var(--dsw-radius-sm)',
                      border: '1px solid var(--dsw-alias-border-l1)',
                      touchAction: 'none',
                      transition: 'box-shadow 180ms ease, background-color 180ms ease, border-color 180ms ease',
                      boxShadow: isDragged ? 'var(--dsw-elevation-prominent)' : 'none',
                      background: isDragged ? 'var(--dsw-alias-interactive-bg-hover)' : undefined,
                      borderColor: isDragged ? 'var(--dsw-alias-brand-primary)' : undefined,
                      zIndex: isDragged ? 2 : undefined,
                      position: 'relative',
                    },
                    onPointerDown: isFixed ? undefined : beginDrag,
                    onDragStart: (event) => event.preventDefault(),
                  }, [
                    h('span', {
                      key: 'pin', title: isFixed ? t('fixedLabel') : t('dragHint'),
                      'aria-label': isFixed ? t('fixedLabel') : t('dragHint'),
                      style: {
                        width: 18, textAlign: 'center',
                        color: isDragged ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-secondary)',
                        fontSize: 13, userSelect: 'none', cursor: isFixed ? 'default' : 'grab',
                        transform: isDragged ? 'scale(1.15)' : 'scale(1)',
                        transition: 'transform 180ms cubic-bezier(.2,.8,.2,1), color 180ms ease',
                      },
                    }, isFixed ? '📌' : '⠿'),
                  h('input', {
                    key: 'name', type: 'text', value: drafts[tab.id] ?? tab.label,
                    'aria-label': `${t('nameHint')} ${index + 1}`,
                    style: { ...inputStyle, flex: 1 },
                    onChange: (event) => setDrafts({ ...drafts, [tab.id]: event.target.value }),
                    onBlur: () => commit(tab.id),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') { event.preventDefault(); commit(tab.id); event.currentTarget.blur() }
                    },
                  }),
                  h('button', {
                    key: 'up', type: 'button', 'data-tabs-move': 'up', 'data-tabs-id': tab.id,
                    disabled: isFixed || index <= 1, title: t('moveUp'), 'aria-label': t('moveUp'),
                    style: { ...smallButtonStyle, opacity: isFixed || index <= 1 ? 0.4 : 1 },
                    onClick: () => moveTab(tab.id, -1, slots, ctx),
                  }, '↑'),
                  h('button', {
                    key: 'down', type: 'button', 'data-tabs-move': 'down', 'data-tabs-id': tab.id,
                    disabled: isFixed || index >= tabs.length - 1, title: t('moveDown'), 'aria-label': t('moveDown'),
                    style: { ...smallButtonStyle, opacity: isFixed || index >= tabs.length - 1 ? 0.4 : 1 },
                    onClick: () => moveTab(tab.id, 1, slots, ctx),
                  }, '↓'),
                ])
              })),
          h('div', { key: 'actions', style: { display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 18 } }, [
            h('button', {
              key: 'reset', type: 'button', title: t('resetHint'), style: smallButtonStyle,
              onClick: () => resetAll(slots, ctx),
            }, t('reset')),
            h('button', {
              key: 'close', type: 'button', style: smallButtonStyle,
              onClick: () => publishManager({ open: false }),
            }, t('close')),
          ]),
        ]))
      }

      return {
        inject: ['slots', 'locale', 'conversation', 'sessions'],
        apply(ctx) {
          ctx.effect(() => {
            try { return ctx.locale.register(NS, dictionaries) } catch (error) {
              if (!/already has locale/.test(String(error))) throw error
              return undefined
            }
          }, 'conversation-tabs: dictionaries')
          const t = ctx.locale.bind(NS)
          const slots = ctx.slots

          const unsubscribe = slots.subscribe('conversation.view', () => applyConfig(slots, ctx))
          ctx.effect(() => unsubscribe, 'conversation-tabs: view slot subscription')
          ctx.effect(() => () => restoreNativeLabels(slots), 'conversation-tabs: restore native labels')
          applyConfig(slots, ctx)

          slots.inject('conversation.session.header.views.actions', () => slots.register({
            name: 'conversation.session.header.views.actions',
            id: 'local-suite.conversation-tabs.manage',
            order: 500,
            locale: NS,
          }, () => h(TabsManagerRow, { t })))
          slots.inject('shell.overlay', () => slots.register({
            name: 'shell.overlay',
            id: 'local-suite.conversation-tabs.manager',
            order: 320,
            locale: NS,
          }, () => h(TabsManagerOverlay, { t, slots, ctx })))
        },
      }
    }
    features.push(['conversation-tabs', make_conversation_tabs])

    // ==================== 域 3：更多菜单精简 ====================
    // ---- feature: show / hide the plugin entries inside DSH's "More" menus ----
    function make_entry_menu(require, suite) {
      const React = require('react')
      const h = React.createElement
      const { useSyncExternalStore, useState, useEffect } = React

      const NS = 'dsh-local-suite-entry-menu'
      const STORAGE_KEY = 'dsh-local-suite:entry-menu:v1'
      const PANEL_MORE_KEY = 'dsh-local-suite:panel-more:v1'
      const REGIONS = [
        { id: 'sidebar' },
        { id: 'conversation' },
        { id: 'rightbar' },
      ]
      /** The slots that host DSH's own `entry-customization` menu. */
      const TARGETS = [
        { slot: 'sidebar.panellist.actions', region: 'sidebar' },
        { slot: 'conversation.session.header.views.actions', region: 'conversation' },
        { slot: 'sidebar.right.tab.guide.actions', region: 'rightbar' },
      ]
      const ENTRY_ID = 'entry-customization'
      const STYLE_ID = 'dsh-local-suite-entry-menu-style'

      const dictionaries = {
        zh: {
          nav: '更多菜单',
          desc: '控制侧边栏、会话标题栏和右侧栏的「更多」菜单里的插件入口。默认全部隐藏，修改后立即生效。',
          sidebar: '侧边栏「更多」菜单',
          sidebarHint: '左侧插件列表底部的「更多」菜单',
          panelMore: '插件面板默认放入「更多」',
          panelMoreDesc: 'DSH 每次重开都会把左侧插件面板重新固定。这里可让它们默认进入「更多」，无需隐藏，仍可随时打开；已放入「更多」的入口也能单独固定回来。',
          panelMoreAll: '默认全部放入「更多」',
          panelMoreAllHint: '新打开的插件面板默认收进「更多」，不再占用左侧栏',
          panelMoreEntry: '放入「更多」',
          panelMoreEntryHint: '关闭则保持固定在左侧栏',
          conversation: '会话「更多会话视图」菜单',
          conversationHint: '会话标题栏标签页右侧的「…」菜单',
          rightbar: '右侧栏「更多」菜单',
          rightbarHint: '右侧栏引导页中的「更多」菜单',
          browse: '显示「浏览更多插件」',
          browseHint: '在菜单底部显示打开插件市场的入口',
          create: '显示「创建你的插件」',
          createHint: '在菜单底部显示创建插件的入口',
          reset: '恢复默认（全部隐藏）',
          resetHint: '隐藏所有「浏览更多插件」和「创建你的插件」入口',
        },
        en: {
          nav: 'More menus',
          desc: 'Control the plugin entries inside the "More" menus of the sidebar, conversation header and right sidebar. All are hidden by default; changes apply immediately.',
          sidebar: 'Sidebar "More" menu',
          sidebarHint: 'The "More" menu at the bottom of the left plugin list',
          panelMore: 'Default plugin panels to "More"',
          panelMoreDesc: 'DSH re-pins left sidebar plugin panels on every launch. Choose which panels start in "More" instead of being hidden — they stay reachable and can be opened anytime.',
          panelMoreAll: 'Put every panel in "More" by default',
          panelMoreAllHint: 'Newly loaded plugin panels start in "More" instead of the sidebar',
          panelMoreEntry: 'Put in "More"',
          panelMoreEntryHint: 'Turn off to keep this panel pinned in the sidebar',
          conversation: 'Conversation "More views" menu',
          conversationHint: 'The "…" menu beside the conversation view tabs',
          rightbar: 'Right sidebar "More" menu',
          rightbarHint: 'The "More" menu on the right sidebar guide',
          browse: 'Show "Browse other plugins"',
          browseHint: 'Show the entry that opens the plugin marketplace at the bottom of the menu',
          create: 'Show "Create your plugin"',
          createHint: 'Show the entry that creates a plugin at the bottom of the menu',
          reset: 'Restore defaults (hide all)',
          resetHint: 'Hide every "Browse other plugins" and "Create your plugin" entry',
        },
      }

      function normalize(raw) {
        const out = {}
        for (const region of REGIONS) {
          const source = raw && typeof raw === 'object' && raw[region.id] && typeof raw[region.id] === 'object' ? raw[region.id] : {}
          out[region.id] = { browse: source.browse === true, create: source.create === true }
        }
        return out
      }

      function readStored() {
        try {
          const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null')
          return raw && typeof raw === 'object' ? raw : null
        } catch { return null }
      }

      let settings = normalize(readStored())
      const listeners = new Set()
      function getSettings() { return settings }
      function subscribeSettings(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      }
      function commitSettings(patch) {
        settings = normalize({ ...settings, ...patch })
        try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)) } catch {}
        for (const listener of [...listeners]) {
          try { listener() } catch {}
        }
      }

      // Default pin state for DSH's left-sidebar plugin panels. DSH keeps
      // `panelPins` in memory, so manually unpinned panels reappear pinned on
      // the next launch; applying these defaults on mount makes "More" stick.
      function normalizePanelMore(raw) {
        const source = raw && typeof raw === 'object' ? raw : {}
        const overrides = {}
        if (source.overrides && typeof source.overrides === 'object') {
          for (const [id, value] of Object.entries(source.overrides)) {
            if (typeof value === 'boolean') overrides[id] = value
          }
        }
        return { allMore: source.allMore === true, overrides }
      }
      function readPanelMore() {
        try {
          const raw = JSON.parse(window.localStorage.getItem(PANEL_MORE_KEY) || 'null')
          return raw && typeof raw === 'object' ? raw : null
        } catch { return null }
      }
      let panelMore = normalizePanelMore(readPanelMore())
      const panelMoreListeners = new Set()
      function getPanelMore() { return panelMore }
      function subscribePanelMore(listener) {
        panelMoreListeners.add(listener)
        return () => { panelMoreListeners.delete(listener) }
      }

      function sidebarInjected(slots) {
        try {
          const entry = (slots.entriesOfSlot('sidebar') || [])[0]
          return typeof entry?.inject === 'function' ? entry.inject() : null
        } catch { return null }
      }

      function panelMoreStateOf(id) {
        const state = getPanelMore()
        return Object.hasOwn(state.overrides, id) ? state.overrides[id] : state.allMore
      }

      let panelMoreSeen = new Set()
      function applyPanelMore(slots, onlyNew = false) {
        const injected = sidebarInjected(slots)
        const panels = injected?.hooks?.panels?.getSnapshot?.() || []
        const unpinned = injected?.hooks?.entryPins?.getSnapshot?.() || []
        if (typeof injected?.setPinned !== 'function' || panels.length === 0) return
        const ids = new Set()
        for (const panel of panels) {
          ids.add(panel.id)
          if (panel.id === 'plugins' || (onlyNew && panelMoreSeen.has(panel.id))) continue
          const wantMore = panelMoreStateOf(panel.id)
          if (wantMore !== unpinned.includes(panel.id)) injected.setPinned(panel.id, !wantMore)
        }
        panelMoreSeen = ids
      }

      function commitPanelMore(patch, slots) {
        panelMore = normalizePanelMore({ ...panelMore, ...patch })
        try { window.localStorage.setItem(PANEL_MORE_KEY, JSON.stringify(panelMore)) } catch {}
        applyPanelMore(slots)
        for (const listener of [...panelMoreListeners]) {
          try { listener() } catch {}
        }
      }

      // Entry components are patched in place. `patched` keeps strong references
      // only while the plugin is mounted so the wrapper can be replaced by the
      // original component in `dispose`; `wrapped` itself is a WeakMap.
      const wrapped = new WeakMap()
      const patched = new Set()

      function patchEntry(slots, target) {
        let entries = []
        try { entries = slots.entries(target.slot) || [] } catch { return }
        const entry = entries.find(item => item && item.options && item.options.id === ENTRY_ID)
        if (!entry || typeof entry.component !== 'function') return
        const record = wrapped.get(entry)
        if (record && entry.component === record.wrapper) return
        // A fresh wrapper type per (entry, original component) pair: if DSH
        // hot-reloads the host entry, React remounts instead of reusing hook
        // state that belonged to the previous component implementation.
        const Original = record && entry.component === record.original ? record.original : entry.component
        const region = target.region
        // DSH's EntryMenuContent is a function component that itself calls
        // hooks (usePluginNavigation/useCallback). It is invoked like a child
        // component here so those hooks attach to this wrapper's fiber, which
        // is stable for the lifetime of `Original`; `displayName` documents
        // the indirection, and a new wrapper is created if `Original` changes.
        function LocalSuiteEntryMenu(props) {
          const current = useSyncExternalStore(subscribeSettings, getSettings, getSettings)
          const element = Original(props)
          if (!React.isValidElement(element) || !props || typeof props.t !== 'function') return element
          const flags = current[region]
          const installLabel = props.t('install')
          const createLabel = props.t('create')
          let droppedInstall = false
          const children = React.Children.toArray(element.props.children).filter(child => {
            if (!React.isValidElement(child) || !child.props) return true
            const label = child.props.children
            if (label === installLabel) { droppedInstall = flags.browse !== true; return flags.browse === true }
            if (label === createLabel) return flags.create === true
            return true
          })
          // `separatorBefore` was computed by the host before filtering. Keep a
          // separator above "Create your plugin" when the install row that
          // provided it is now hidden and plugin rows remain above.
          if (droppedInstall) {
            const createIndex = children.findIndex(child => React.isValidElement(child) && child.props && child.props.children === createLabel)
            if (createIndex > 0) {
              const child = children[createIndex]
              if (child.props.separatorBefore !== true) {
                children[createIndex] = React.cloneElement(child, { separatorBefore: true }, child.props.children)
              }
            }
          }
          return React.cloneElement(element, undefined, children)
        }
        LocalSuiteEntryMenu.displayName = 'LocalSuiteEntryMenu(' + region + ')'
        entry.component = LocalSuiteEntryMenu
        wrapped.set(entry, { wrapper: LocalSuiteEntryMenu, original: Original })
        patched.add(entry)
      }

      function otherActionEntries(slots, slot) {
        try {
          return (slots.entriesOfSlot(slot) || []).filter(item => !item.options || item.options.id !== ENTRY_ID).length
        } catch { return 0 }
      }

      /** True when some sidebar panel is unpinned and therefore only reachable from the More menu. */
      function hasUnpinnedPanels(slots) {
        try {
          const total = (slots.entriesOfSlot('sidebar.panellist') || []).length
          if (total === 0) return false
          const anchor = document.querySelector('nav[class*="panelList"] [class*="moreAnchor"]')
          const navRoot = anchor ? anchor.closest('nav') : null
          if (!navRoot) return true
          const rendered = navRoot.querySelectorAll('[class*="panelEntry"]').length
          return rendered < total
        } catch { return false }
      }

      function syncTriggers(slots) {
        try {
          const root = document.documentElement
          if (!root) return
          const s = getSettings()
          const sidebarQuiet = !s.sidebar.browse && !s.sidebar.create &&
            otherActionEntries(slots, 'sidebar.panellist.actions') === 0 && !hasUnpinnedPanels(slots)
          const rightQuiet = !s.rightbar.browse && !s.rightbar.create &&
            otherActionEntries(slots, 'sidebar.right.tab.guide.actions') === 0
          root.toggleAttribute('data-dsh-suite-hide-sidebar-more', sidebarQuiet)
          root.toggleAttribute('data-dsh-suite-hide-rightbar-more', rightQuiet)
        } catch {}
      }

      const CSS = [
        'html[data-dsh-suite-hide-sidebar-more] nav [class*="moreAnchor"] { display: none !important; }',
        'html[data-dsh-suite-hide-rightbar-more] [data-sidebar-right-guide] [class*="moreAnchor"] { display: none !important; }',
      ].join('\n')

      const toggleStyle = {
        display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0',
        borderBottom: '1px solid var(--dsw-alias-border-l1)', cursor: 'pointer',
      }
      const buttonStyle = {
        padding: '4px 10px', fontSize: 12, borderRadius: 'var(--dsw-radius-sm)', cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-l1)', background: 'transparent', color: 'inherit',
      }

      function Toggle(props) {
        return h('label', { style: toggleStyle }, [
          h(SuiteSwitch, {
            key: 'input', setting: props.setting, checked: props.checked,
            onChange: props.onChange,
          }),
          h('span', { key: 'text', style: { display: 'flex', flexDirection: 'column', gap: 2 } }, [
            h('span', { key: 'label', style: { fontSize: 13 } }, props.label),
            h('span', { key: 'hint', style: { fontSize: 11, opacity: 0.75 } }, props.hint),
          ]),
        ])
      }

      function PanelMoreSettings({ t, slots }) {
        const state = useSyncExternalStore(subscribePanelMore, getPanelMore, getPanelMore)
        const [, setRevision] = useState(0)
        useEffect(() => {
          const off = ['sidebar.panellist', 'sidebar'].map(slot => {
            try { return slots.subscribe(slot, () => setRevision(value => value + 1)) } catch { return null }
          })
          return () => { for (const dispose of off) { if (dispose) { try { dispose() } catch {} } } }
        }, [slots])
        const panels = (sidebarInjected(slots)?.hooks?.panels?.getSnapshot?.() || [])
          .filter(panel => panel.id !== 'plugins')
        return h('section', {
          key: 'panel-more', 'data-panel-more-settings': '',
          style: { border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 'var(--dsw-radius-sm)', padding: '10px 12px' },
        }, [
          h('div', { key: 'title', style: { fontSize: 13, fontWeight: 600 } }, t('panelMore')),
          h('div', { key: 'desc', style: { fontSize: 11, lineHeight: 1.5, opacity: 0.75, marginBottom: 4 } }, t('panelMoreDesc')),
          h(Toggle, {
            key: 'all', setting: 'panel-more.allMore', checked: state.allMore,
            label: t('panelMoreAll'), hint: t('panelMoreAllHint'),
            onChange: value => commitPanelMore({ allMore: value, overrides: {} }, slots),
          }),
          ...panels.map(panel => h(Toggle, {
            key: 'panel-' + panel.id, setting: 'panel-more.' + panel.id,
            checked: Object.hasOwn(state.overrides, panel.id) ? state.overrides[panel.id] : state.allMore,
            label: panel.label, hint: t('panelMoreEntryHint'),
            onChange: value => commitPanelMore({ overrides: { ...state.overrides, [panel.id]: value } }, slots),
          })),
        ])
      }

      function EntryMenuSettings(props) {
        const { t, slots } = props
        const current = useSyncExternalStore(subscribeSettings, getSettings, getSettings)
        const set = (region, key, value) => commitSettings({ [region]: { ...current[region], [key]: value } })
        const reset = () => commitSettings(normalize(null))
        return h('div', {
          'data-local-suite-entry-menu-settings': '',
          style: { display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 720 },
        }, [
          h('div', { key: 'desc', style: { fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' } }, t('desc')),
          h(PanelMoreSettings, { key: 'panel-more', t, slots }),
          ...REGIONS.map(region => h('section', {
            key: region.id, 'data-entry-menu-region': region.id,
            style: { border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 'var(--dsw-radius-sm)', padding: '10px 12px' },
          }, [
            h('div', { key: 'title', style: { fontSize: 13, fontWeight: 600 } }, t(region.id)),
            h('div', { key: 'hint', style: { fontSize: 11, opacity: 0.75, marginBottom: 4 } }, t(region.id + 'Hint')),
            h(Toggle, {
              key: 'browse', setting: 'entry-menu.' + region.id + '.browse', checked: current[region.id].browse,
              label: t('browse'), hint: t('browseHint'),
              onChange: value => set(region.id, 'browse', value),
            }),
            h(Toggle, {
              key: 'create', setting: 'entry-menu.' + region.id + '.create', checked: current[region.id].create,
              label: t('create'), hint: t('createHint'),
              onChange: value => set(region.id, 'create', value),
            }),
          ])),
          h('div', { key: 'actions', style: { display: 'flex', justifyContent: 'flex-start' } }, h('button', {
            type: 'button', 'data-entry-menu-reset': '', title: t('resetHint'), style: buttonStyle,
            onClick: reset,
          }, t('reset'))),
        ])
      }

      return {
        inject: ['slots', 'locale'],
        apply(ctx) {
          ctx.effect(() => {
            try { return ctx.locale.register(NS, dictionaries) } catch (error) {
              if (!/already has locale/.test(String(error))) throw error
              return undefined
            }
          }, 'entry-menu: dictionaries')
          const t = ctx.locale.bind(NS)
          const slots = ctx.slots

          ctx.effect(() => {
            const style = document.createElement('style')
            style.id = STYLE_ID
            style.textContent = CSS
            document.head.appendChild(style)
            return () => { style.remove() }
          }, 'entry-menu: styles')

          ctx.effect(() => {
            const off = ['sidebar.panellist', 'sidebar'].map(slot => {
              try { return slots.subscribe(slot, () => applyPanelMore(slots, true)) } catch { return null }
            })
            applyPanelMore(slots)
            return () => { for (const dispose of off) { if (dispose) { try { dispose() } catch {} } } }
          }, 'entry-menu: panel more defaults')

          ctx.effect(() => {
            const patchAll = () => { for (const target of TARGETS) patchEntry(slots, target) }
            const unsubscribes = TARGETS.map(target => slots.subscribe(target.slot, patchAll))
            patchAll()
            return () => {
              for (const unsubscribe of unsubscribes) { try { unsubscribe() } catch {} }
              for (const entry of patched) {
                const record = wrapped.get(entry)
                if (record && entry.component === record.wrapper) entry.component = record.original
              }
              patched.clear()
            }
          }, 'entry-menu: entry wrappers')

          ctx.effect(() => {
            let scheduled = false
            let cancelPending = null
            const run = () => { scheduled = false; cancelPending = null; syncTriggers(slots) }
            const schedule = () => {
              if (scheduled) return
              scheduled = true
              if (typeof requestAnimationFrame === 'function') {
                const id = requestAnimationFrame(run)
                cancelPending = () => { if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id) }
              } else {
                const id = setTimeout(run, 50)
                cancelPending = () => clearTimeout(id)
              }
            }
            const unsubscribe = subscribeSettings(() => run())
            // `otherActionEntries` reads slot registrations rather than DOM, so
            // slot changes must reschedule even when no child node was added.
            const slotUnsubscribes = ['sidebar.panellist.actions', 'sidebar.panellist', 'sidebar.right.tab.guide.actions', 'sidebar.right.tab.guide']
              .map(slot => { try { return slots.subscribe(slot, schedule) } catch { return null } })
              .filter(Boolean)
            const observer = typeof MutationObserver === 'function' && document.body
              ? new MutationObserver(schedule) : null
            if (observer) observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'aria-hidden', 'data-sidebar-right-guide'] })
            syncTriggers(slots)
            return () => {
              unsubscribe()
              // A queued frame/timer would otherwise run after disposal and put
              // data-dsh-suite-hide-* back on <html>.
              scheduled = false
              if (cancelPending !== null) { cancelPending(); cancelPending = null }
              for (const off of slotUnsubscribes) { try { off() } catch {} }
              if (observer) observer.disconnect()
              const root = document.documentElement
              if (root) {
                root.removeAttribute('data-dsh-suite-hide-sidebar-more')
                root.removeAttribute('data-dsh-suite-hide-rightbar-more')
              }
            }
          }, 'entry-menu: trigger visibility')

          const disposeSection = suite.registerSettingsSection({
            id: 'entry-menu',
            tab: 'sidebar',
            order: 60,
            title: () => t('nav'),
            render: () => h(EntryMenuSettings, { t, slots }),
          })
          ctx.effect(() => disposeSection, 'entry-menu: sidebar settings section')
        },
      }
    }
    features.push(['entry-menu', make_entry_menu])

    // ==================== 域 4：文件与文件夹 ====================
    // ---- feature: workspace-show-files ----
    // A workspace row's "..."/right-click menu opens a rightbar tree rooted at
    // the clicked folder, inside the session already on screen. DSH's built-in
    // "files" tab is rooted at the session's cwd and cannot be re-rooted, so a
    // small dedicated tab lists the chosen folder through DSH's own
    // workspaceFiles Remote. No session is opened or switched.
    function make_workspace_show_files(require, suite) {

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useSyncExternalStore, useRef } = React

    const NS = 'local-suite-show-files'
    const ICON_KEY = 'local-suite-show-files.folder'
    const DELETE_ICON_KEY = 'local-suite-show-files.delete'
    const FOLDER_ID = 'local-suite-folder'
    const FOLDER_KIND = 'local-suite-folder'
    const ARCHIVE_ID = 'local-suite-workspace-archives'
    const ARCHIVE_KIND = 'local-suite-workspace-archives'
    const suiteSwitchStore = { subscribe: subscribeSuiteSwitches, getSnapshot: getSuiteSwitches }
    const SETTINGS_KEY = 'dsh-local-suite:folder-tree:v1'
    const CREATE_PATH = '/api/local-suite/folder-create'
    const RENAME_PATH = '/api/local-suite/folder-rename'
    const DELETE_PATH = '/api/local-suite/folder-delete'
    const ARCHIVE_LIST_PATH = '/api/local-suite/workspace-archives'
    const ARCHIVE_RESTORE_PATH = '/api/local-suite/workspace-archives-restore'
    const DEFAULT_SETTINGS = Object.freeze({
      menuEnabled: true,
      archivedMenuEnabled: true,
      archivedScopeEnabled: true,
      folderToChat: true,
      showHidden: true,
      sort: 'folders-first',
      maxEntries: 2000,
      showSize: false,
      compact: false,
      opsEnabled: true,
      deleteEnabled: true,
    })

    const dictionaries = {
      zh: {
        menu: '显示当前文件夹的所有文件',
        failure: '无法显示该文件夹的文件，请重试。',
        archivedMenu: '显示当前工作区归档对话',
        hideArchivedMenu: '隐藏已归档',
        archivedFailure: '无法显示该工作区的归档对话，请重试。',
        archivedTitle: '工作区归档对话',
        archivedLoading: '读取归档对话中…',
        archivedEmpty: '当前工作区没有归档对话',
        archivedReload: '刷新',
        refreshed: '已刷新',
        archivedRestore: '恢复并打开',
        archivedRestoring: '恢复中…',
        archivedRestoreFailed: '恢复失败：{error}',
        archivedCount: '共 {n} 条归档对话',
        archivedMenuEnabled: '在工作区菜单中显示「归档对话」',
        archivedMenuEnabledHint: '关闭后，左侧工作区右键 /「更多」菜单不再显示「显示当前工作区归档对话」。',
        archivedScopeEnabled: '归档对话仅显示当前工作区',
        archivedScopeEnabledHint: '开启后，显示归档时其他工作区的归档会话不会显示，且不会折叠任何工作区；关闭则使用 DSH 原生全局归档视图。',
         addFolderToChat: '添加文件夹到对话',
         addCurrentFolderToChat: '添加当前文件夹到对话',
         addToChatFailed: '无法把文件夹加入对话，请重试。',
        title: '文件夹文件',
        up: '返回上级',
        empty: '文件夹为空',
        loading: '读取中…',
        openFailed: '无法读取该文件夹',
        settingsNav: '文件夹预览',
        settingsDesc: '这些选项只影响当前会话右侧栏的文件夹预览，不会新建或切换会话。',
        menuEnabled: '在工作区菜单中显示',
        menuEnabledHint: '关闭后，左侧工作区右键 /「更多」菜单不再显示「显示当前文件夹的所有文件」。',
        folderToChat: '在文件夹操作菜单显示「添加到对话」',
        folderToChatHint: '这是本插件的目录专用动作，与 DSH 内置的文件动作分开；开启后每行「⋯」菜单与顶部「新建」菜单会出现目录引用动作。',
        showHidden: '显示隐藏文件（. 开头）',
        showHiddenHint: '默认开启，可显示 .git、.gitignore 等条目。',
        sort: '排序方式',
        sortHint: '选择文件列表的排列顺序。',
        sortNameAsc: '名称 A → Z',
        sortNameDesc: '名称 Z → A',
        sortFoldersFirst: '文件夹优先',
        maxEntries: '最多显示条目',
        maxEntriesHint: '最多显示的条目数，范围 100–2000；本地读取上限为 2000 项。',
        showSize: '显示文件大小',
        showSizeHint: '在文件右侧显示文件系统返回的大小；目录不显示。',
        compact: '紧凑行距',
        compactHint: '缩小列表行高，一屏可看到更多文件。',
        opsEnabled: '显示文件操作',
        opsEnabledHint: '在顶部显示「新建」菜单、每行显示「⋯」操作菜单（重命名 / 删除 / 添加到对话）。',
        deleteEnabled: '右键菜单显示删除',
        deleteEnabledHint: '在工作区文件与文件夹的右键菜单中提供「删除」动作；删除前会二次确认，且不可撤销。',
        new: '新建',
        newFile: '新建文件',
        newFolder: '新建文件夹',
        rename: '重命名',
        delete: '删除',
        actions: '操作',
        nameLabel: '名称',
        namePlaceholder: '输入名称',
        confirm: '确定',
        cancel: '取消',
        busy: '处理中…',
        deleteConfirm: '确定删除「{name}」吗？此操作不可撤销。',
        invalidName: '名称无效：不能包含 / 或 \\，不能以空格或句点结尾。',
        createFailed: '创建失败：{error}',
        renameFailed: '重命名失败：{error}',
        deleteFailed: '删除失败：{error}',
        deleteMenuFailed: '无法删除，请重试。',
        created: '已创建',
        renamed: '已重命名',
        deleted: '已删除',
        reset: '恢复默认',
        status: '显示 {shown} / {total} 项',
        truncated: '内容过多，仅显示前 {limit} 项。',
        truncatedServer: '目录条目超过 2000 项，仅读取前 2000 项。',
      },
      en: {
        menu: 'Show all files in this folder',
        failure: 'Could not show the files. Try again.',
        archivedMenu: 'Show archived conversations for this workspace',
        hideArchivedMenu: 'Hide archived conversations',
        archivedFailure: 'Could not show archived conversations for this workspace. Try again.',
        archivedTitle: 'Workspace archived conversations',
        archivedLoading: 'Loading archived conversations…',
        archivedEmpty: 'No archived conversations in this workspace',
        archivedReload: 'Refresh',
        refreshed: 'Refreshed',
        archivedRestore: 'Restore and open',
        archivedRestoring: 'Restoring…',
        archivedRestoreFailed: 'Restore failed: {error}',
        archivedCount: '{n} archived conversations',
        archivedMenuEnabled: 'Show “archived conversations” in workspace menu',
        archivedMenuEnabledHint: 'Turn off to remove “Show archived conversations for this workspace” from the workspace right-click / More menu.',
        archivedScopeEnabled: 'Scope archived conversations to the clicked workspace',
        archivedScopeEnabledHint: 'When on, archived sessions of other workspaces stay hidden without folding them; when off, DSH’s global archived view is used.',
         addFolderToChat: 'Add folder to chat',
         addCurrentFolderToChat: 'Add current folder to chat',
         addToChatFailed: 'Could not add the folder to the chat. Try again.',
        title: 'Folder files',
        up: 'Up one level',
        empty: 'Folder is empty',
        loading: 'Loading…',
        openFailed: 'Could not read the folder',
        settingsNav: 'Folder preview',
        settingsDesc: 'These options affect only the folder preview in the current session’s right sidebar; no session is opened or switched.',
        menuEnabled: 'Show in workspace menu',
        menuEnabledHint: 'Turn off to remove “Show all files in this folder” from the workspace right-click / More menu.',
        folderToChat: 'Show “Add to chat” in folder action menus',
        folderToChatHint: 'This plugin’s directory-only action, separate from DSH’s built-in file action; when on, the directory reference appears in each row’s “⋯” menu and the top “New” menu.',
        showHidden: 'Show hidden files (dot-prefixed)',
        showHiddenHint: 'On by default, so .git, .gitignore and similar entries appear.',
        sort: 'Sort order',
        sortHint: 'Choose how entries are ordered.',
        sortNameAsc: 'Name A → Z',
        sortNameDesc: 'Name Z → A',
        sortFoldersFirst: 'Folders first',
        maxEntries: 'Maximum entries',
        maxEntriesHint: 'How many entries to display per folder, from 100 to 2000; the local read cap is 2000.',
        showSize: 'Show file sizes',
        showSizeHint: 'Show the filesystem size to the right of files; directories are omitted.',
        compact: 'Compact rows',
        compactHint: 'Reduce row height so more files fit on screen.',
        opsEnabled: 'Show file actions',
        opsEnabledHint: 'Show a “New” menu at the top and a “⋯” menu on each row (rename / delete / add to chat).',
        deleteEnabled: 'Show Delete in right-click menu',
        deleteEnabledHint: 'Offer a “Delete” action in the workspace right-click menu for files and folders; deletion asks for confirmation and cannot be undone.',
        new: 'New',
        newFile: 'New file',
        newFolder: 'New folder',
        rename: 'Rename',
        delete: 'Delete',
        actions: 'Actions',
        nameLabel: 'Name',
        namePlaceholder: 'Enter a name',
        confirm: 'Confirm',
        cancel: 'Cancel',
        busy: 'Working…',
        deleteConfirm: 'Delete “{name}”? This cannot be undone.',
        invalidName: 'Invalid name: cannot contain / or \\, or end with a space or dot.',
        createFailed: 'Create failed: {error}',
        renameFailed: 'Rename failed: {error}',
        deleteFailed: 'Delete failed: {error}',
        deleteMenuFailed: 'Could not delete. Try again.',
        created: 'Created',
        renamed: 'Renamed',
        deleted: 'Deleted',
        reset: 'Restore defaults',
        status: 'Showing {shown} / {total}',
        truncated: 'Too many entries; showing the first {limit}.',
        truncatedServer: 'This folder has more than 2000 entries; only the first 2000 were read.',
      },
    }

    function normalizeSettings(raw) {
      const value = raw !== null && typeof raw === 'object' ? raw : {}
      const sort = ['name-asc', 'name-desc', 'folders-first'].includes(value.sort)
        ? value.sort
        : DEFAULT_SETTINGS.sort
      const number = Number(value.maxEntries)
      const maxEntries = Number.isFinite(number)
        ? Math.max(100, Math.min(2000, Math.round(number)))
        : DEFAULT_SETTINGS.maxEntries
      return {
        menuEnabled: value.menuEnabled !== false,
        archivedMenuEnabled: value.archivedMenuEnabled !== false,
        archivedScopeEnabled: value.archivedScopeEnabled !== false,
        folderToChat: value.folderToChat !== false,
        showHidden: value.showHidden !== false,
        sort,
        maxEntries,
        showSize: value.showSize === true,
        compact: value.compact === true,
        opsEnabled: value.opsEnabled !== false,
        deleteEnabled: value.deleteEnabled !== false,
      }
    }

    function readSettings() {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY)
        return normalizeSettings(raw === null ? null : JSON.parse(raw))
      } catch {
        return { ...DEFAULT_SETTINGS }
      }
    }

    let settings = null
    const settingsListeners = new Set()
    function getSettings() {
      if (settings === null) settings = readSettings()
      return settings
    }
    function subscribeSettings(listener) {
      settingsListeners.add(listener)
      return () => { settingsListeners.delete(listener) }
    }
    function commitSettings(patch) {
      const next = normalizeSettings({ ...getSettings(), ...patch })
      settings = next
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch {}
      for (const listener of [...settingsListeners]) {
        try { listener() } catch {}
      }
      return next
    }
    function useFolderSettings() {
      return useSyncExternalStore(subscribeSettings, getSettings, getSettings)
    }

    // Right-click delete is launched from a context-menu action, which is not
    // a React component. A tiny store carries the pending request to a
    // confirmation dialog mounted as a shell overlay; a separate revision
    // lets every open folder tree reload after a successful delete.
    let deleteRequest = null
    const deleteListeners = new Set()
    function subscribeDelete(listener) { deleteListeners.add(listener); return () => deleteListeners.delete(listener) }
    function getDelete() { return deleteRequest }
    function emitDelete(request) {
      deleteRequest = request
      for (const listener of [...deleteListeners]) { try { listener() } catch {} }
    }
    let treeRevision = 0
    const treeListeners = new Set()
    function subscribeTree(listener) { treeListeners.add(listener); return () => treeListeners.delete(listener) }
    function getTreeRevision() { return treeRevision }
    function bumpTree() {
      treeRevision += 1
      for (const listener of [...treeListeners]) { try { listener() } catch {} }
    }

    function formatSize(size) {
      if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) return ''
      if (size < 1024) return `${size} B`
      const units = ['KB', 'MB', 'GB', 'TB']
      let value = size / 1024
      let unit = 0
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
      }
      return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
    }

    function sortEntries(entries, mode) {
      const rows = Array.isArray(entries) ? entries.slice() : []
      const byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
      if (mode === 'folders-first') {
        rows.sort((a, b) => Number(b.type === 'directory') - Number(a.type === 'directory') || byName(a, b))
      } else if (mode === 'name-desc') {
        rows.sort((a, b) => -byName(a, b))
      } else if (mode === 'name-asc') {
        rows.sort(byName)
      }
      return rows
    }

    function controlText(label, hint) {
      return h('span', { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } }, [
        h('span', { style: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' } }, label),
        hint
          ? h('span', { style: { fontSize: 11, lineHeight: 1.45, color: 'var(--dsw-alias-label-secondary)' } }, hint)
          : null,
      ])
    }

    function ToggleControl(props) {
      return h('label', {
        style: {
          display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0',
          cursor: 'pointer', borderBottom: '1px solid var(--dsw-alias-border-l1)',
        },
      }, [
        h(SuiteSwitch, {
          setting: props.setting,
          checked: props.checked,
          onChange: props.onChange,
        }),
        controlText(props.label, props.hint),
      ])
    }

    function SelectControl(props) {
      return h('label', {
        style: {
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          padding: '8px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)',
        },
      }, [
        controlText(props.label, props.hint),
        h('select', {
          'data-setting': props.setting,
          value: String(props.value),
          onChange: (event) => props.onChange(event.currentTarget.value),
          'aria-label': props.label,
          style: {
            flex: '0 0 auto', maxWidth: 180, padding: '5px 8px', font: 'inherit', fontSize: 12,
            border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
            background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
          },
        }, props.options.map((option) => h('option', {
          key: option.value, value: String(option.value),
        }, option.label))),
      ])
    }

    function FolderSettings(props) {
      const { t } = props
      const settings = useFolderSettings()
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720, fontFamily: 'var(--dsw-font-family)' },
        'data-local-suite-folder-settings': '',
      }, [
        h('div', {
          key: 'desc',
          style: {
            fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)',
            padding: '4px 0 10px',
          },
        }, t('settingsDesc')),
        h(ToggleControl, {
          key: 'menuEnabled', setting: 'menuEnabled',
          label: t('menuEnabled'), hint: t('menuEnabledHint'),
          checked: settings.menuEnabled,
          onChange: (value) => commitSettings({ menuEnabled: value }),
        }),
        h(ToggleControl, {
          key: 'archivedMenuEnabled', setting: 'archivedMenuEnabled',
          label: t('archivedMenuEnabled'), hint: t('archivedMenuEnabledHint'),
          checked: settings.archivedMenuEnabled,
          onChange: (value) => commitSettings({ archivedMenuEnabled: value }),
        }),
        h(ToggleControl, {
          key: 'archivedScopeEnabled', setting: 'archivedScopeEnabled',
          label: t('archivedScopeEnabled'), hint: t('archivedScopeEnabledHint'),
          checked: settings.archivedScopeEnabled,
          onChange: (value) => {
            commitSettings({ archivedScopeEnabled: value })
            if (!value) clearArchivedScope()
          },
        }),
        h(ToggleControl, {
          key: 'folderToChat', setting: 'folderToChat',
          label: t('folderToChat'), hint: t('folderToChatHint'),
          checked: settings.folderToChat,
          onChange: (value) => commitSettings({ folderToChat: value }),
        }),
        h(ToggleControl, {
          key: 'showHidden', setting: 'showHidden',
          label: t('showHidden'), hint: t('showHiddenHint'),
          checked: settings.showHidden,
          onChange: (value) => commitSettings({ showHidden: value }),
        }),
        h(SelectControl, {
          key: 'sort', setting: 'sort',
          label: t('sort'), hint: t('sortHint'),
          value: settings.sort,
          options: [
            { value: 'folders-first', label: t('sortFoldersFirst') },
            { value: 'name-asc', label: t('sortNameAsc') },
            { value: 'name-desc', label: t('sortNameDesc') },
          ],
          onChange: (value) => commitSettings({ sort: value }),
        }),
        h(SelectControl, {
          key: 'maxEntries', setting: 'maxEntries',
          label: t('maxEntries'), hint: t('maxEntriesHint'),
          value: settings.maxEntries,
          options: [100, 200, 500, 1000, 2000].map((value) => ({ value, label: String(value) })),
          onChange: (value) => commitSettings({ maxEntries: Number(value) }),
        }),
        h(ToggleControl, {
          key: 'showSize', setting: 'showSize',
          label: t('showSize'), hint: t('showSizeHint'),
          checked: settings.showSize,
          onChange: (value) => commitSettings({ showSize: value }),
        }),
        h(ToggleControl, {
          key: 'compact', setting: 'compact',
          label: t('compact'), hint: t('compactHint'),
          checked: settings.compact,
          onChange: (value) => commitSettings({ compact: value }),
        }),
        h(ToggleControl, {
          key: 'opsEnabled', setting: 'opsEnabled',
          label: t('opsEnabled'), hint: t('opsEnabledHint'),
          checked: settings.opsEnabled,
          onChange: (value) => commitSettings({ opsEnabled: value }),
        }),
        h(ToggleControl, {
          key: 'deleteEnabled', setting: 'deleteEnabled',
          label: t('deleteEnabled'), hint: t('deleteEnabledHint'),
          checked: settings.deleteEnabled,
          onChange: (value) => commitSettings({ deleteEnabled: value }),
        }),
        h('div', { key: 'actions', style: { display: 'flex', justifyContent: 'flex-end', paddingTop: 10 } },
          h('button', {
            type: 'button',
            'data-setting': 'reset',
            onClick: () => commitSettings(DEFAULT_SETTINGS),
            style: {
              padding: '6px 12px', font: 'inherit', fontSize: 12, cursor: 'pointer',
              border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
              background: 'transparent', color: 'var(--dsw-alias-label-primary)',
            },
          }, t('reset'))),
      ])
    }

    function FolderIcon({ size }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': 'true', strokeWidth: 1,
      }, h('path', {
        d: 'M1.5 3.5C1.5 2.948 1.948 2.5 2.5 2.5H6L7.5 4.25H13.5C14.052 4.25 14.5 4.698 14.5 5.25V12.5C14.5 13.052 14.052 13.5 13.5 13.5H2.5C1.948 13.5 1.5 13.052 1.5 12.5V3.5Z',
        stroke: 'currentColor',
      }))
    }

    function TrashIcon({ size }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': 'true', strokeWidth: 1,
      }, [
        h('path', { key: 'lid', d: 'M2.5 4H13.5', stroke: 'currentColor' }),
        h('path', {
          key: 'can',
          d: 'M4 4V12.5C4 13.052 4.448 13.5 5 13.5H11C11.552 13.5 12 13.052 12 12.5V4M6.5 6.5V11M9.5 6.5V11M6 4V3C6 2.448 6.448 2 7 2H9C9.552 2 10 2.448 10 3V4',
          stroke: 'currentColor',
        }),
      ])
    }

    /** Open a rightbar tree rooted at the clicked folder, on the session on screen. */
    async function showWorkspaceFiles(target, services) {
      const { sidebarRight } = services
      const path = target.path
      if (typeof path !== 'string' || path.length === 0) throw new Error('folder unavailable')
      const title = target.displayTitle || path.split(/[\\/]/).filter(Boolean).pop() || path
      sidebarRight.openTab(FOLDER_KIND, { params: { path, title } })
    }

    const ARCHIVED_SCOPE_STYLE_ID = 'local-suite-archived-scope-style'
    let archivedTargetId = ''
    let archivedTargetTitle = ''
    let archivedObserver = null

    /**
     * Reach DSH's live workspace-view store through the registered
     * `sidebar.workspaces` slot. Its `create()` returns the singleton instance
     * that drives the native left sidebar.
     */
    function workspaceViewInstance(ctx) {
      try {
        const entries = ctx.slots?.entriesOfSlot?.('sidebar.workspaces') || []
        for (const entry of entries) {
          const store = entry.store ?? entry.options?.store
          if (typeof store?.create !== 'function') continue
          const instance = store.create()
          const actions = instance?.actions
          if (typeof actions?.setArchivedFilter === 'function') return instance
        }
      } catch {}
      return null
    }

    function archivedFilterStore(ctx) {
      const view = workspaceViewInstance(ctx)
      if (view === null) return null
      return {
        subscribe: (listener) => view.subscribe(listener),
        getSnapshot: () => view.getSnapshot().archivedFilter ?? 'default',
      }
    }

    /**
     * Archived session ids owned by the clicked workspace. DSH's workspace
     * store includes archived sessions in `sessionIds`, so this is exact and
     * independent of DOM nesting or AnimatedRows row cloning.
     */
    function allowedArchivedIds(ctx) {
      try {
        const state = ctx.get?.('workspaces')?.list?.getSnapshot?.()
        const items = state?.items || []
        const workspace = items.find((item) => item.workspaceId === archivedTargetId)
          ?? (archivedTargetTitle !== ''
            ? items.find((item) => item.title === archivedTargetTitle) : undefined)
        if (workspace === undefined) return null
        const archived = new Set(state.archivedSessionIds || [])
        return new Set((workspace.sessionIds || []).filter((id) => archived.has(id)))
      } catch { return null }
    }

    /** Hide archived rows outside the chosen workspace without folding any workspace. */
    function syncArchivedScope(ctx) {
      const area = document.querySelector('[data-sidebar-list-area]')
      if (area === null) return
      const allowed = allowedArchivedIds(ctx)
      for (const row of area.querySelectorAll('[data-row-key^="session:"][aria-description]')) {
        const hide = allowed !== null && !allowed.has(row.dataset.rowKey.slice('session:'.length))
        row.toggleAttribute('data-local-suite-archived-hidden', hide)
      }
    }

    function setArchivedScope(target, ctx) {
      archivedTargetId = target?.workspaceId ?? ''
      archivedTargetTitle = target?.displayTitle || target?.title || ''
      if (document.getElementById(ARCHIVED_SCOPE_STYLE_ID) === null) {
        const style = document.createElement('style')
        style.id = ARCHIVED_SCOPE_STYLE_ID
        style.textContent = '[data-local-suite-archived-hidden] { display: none !important; }'
        document.head.appendChild(style)
      }
      const sync = () => syncArchivedScope(ctx)
      archivedObserver?.disconnect()
      archivedObserver = new MutationObserver(sync)
      const area = document.querySelector('[data-sidebar-list-area]')
      if (area !== null) archivedObserver.observe(area, { childList: true, subtree: true })
      sync()
    }

    function clearArchivedScope() {
      archivedTargetId = ''
      archivedTargetTitle = ''
      archivedObserver?.disconnect()
      archivedObserver = null
      for (const row of document.querySelectorAll('[data-local-suite-archived-hidden]')) {
        row.removeAttribute('data-local-suite-archived-hidden')
      }
    }

    /**
     * Show archived and normal conversations together in DSH's native left
     * sidebar, scoped to the clicked workspace: DSH's archived filter is global,
     * so archived rows of other expanded workspaces are hidden in place instead
     * of folding those workspaces.
     */
    function showSystemArchivedView(target, ctx) {
      const view = workspaceViewInstance(ctx)
      if (view === null) return false
      if (getSettings().archivedScopeEnabled) setArchivedScope(target, ctx)
      else clearArchivedScope()
      view.actions.setArchivedFilter('show')
      return true
    }

    /** Re-hide archived conversations and drop the workspace scope. */
    function hideSystemArchivedView(ctx) {
      const view = workspaceViewInstance(ctx)
      if (view === null) return false
      clearArchivedScope()
      view.actions.setArchivedFilter('default')
      return true
    }

    async function showWorkspaceArchives(target, services) {
      const { sidebarRight } = services
      try {
        if (showSystemArchivedView(target, services.ctx)) return
      } catch {}
      const path = target.path || target.cwd || ''
      const title = target.displayTitle || target.title || (path !== ''
        ? path.split(/[\\/]/).filter(Boolean).pop() : '') || ''
      sidebarRight.openTab(ARCHIVE_KIND, {
        params: { workspaceId: target.workspaceId ?? '', path, title },
      })
    }

    function WorkspaceArchives({ workspaceId, path, title, ctx, t }) {
      const [state, setState] = useState('loading')
      const [sessions, setSessions] = useState([])
      const [loadError, setLoadError] = useState('')
      const [notice, setNotice] = useState('')
      const [restoring, setRestoring] = useState('')
      const [revision, setRevision] = useState(0)
      const label = title || String(path || '').split(/[\\/]/).filter(Boolean).pop() || t('archivedTitle')

      useEffect(() => {
        const controller = new AbortController()
        setState('loading')
        setLoadError('')
        const params = new URLSearchParams()
        if (workspaceId) params.set('workspaceId', workspaceId)
        if (path) params.set('path', path)
        if (title) params.set('title', title)
        const query = params.toString()
        fetch(ARCHIVE_LIST_PATH + '?' + query, { signal: controller.signal })
          .then((response) => response.json().catch(() => ({}))
            .then((value) => response.ok ? value : Promise.reject(new Error(value.error || String(response.status)))))
          .then((value) => {
            setSessions(Array.isArray(value.sessions) ? value.sessions : [])
            setState('ready')
          })
          .catch((error) => {
            if (controller.signal.aborted) return
            setLoadError(error instanceof Error ? error.message : String(error))
            setState('error')
          })
        return () => controller.abort()
      }, [workspaceId, path, revision])

      const restore = async (session) => {
        if (restoring !== '') return
        setRestoring(session.id)
        setNotice('')
        try {
          const response = await fetch(ARCHIVE_RESTORE_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId: session.id }),
          })
          const value = await response.json().catch(() => ({}))
          if (!response.ok) throw new Error(value.error || String(response.status))
          setRevision((value) => value + 1)
          if (typeof ctx?.uiWorkspace?.openSession === 'function') ctx.uiWorkspace.openSession(session.id)
        } catch (error) {
          setNotice(t('archivedRestoreFailed', { error: error instanceof Error ? error.message : String(error) }))
        } finally {
          setRestoring('')
        }
      }

      const buttonStyle = {
        padding: '3px 9px', fontSize: 11, font: 'inherit', cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)',
        background: 'transparent', color: 'var(--dsw-alias-label-primary)',
      }
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', fontFamily: 'var(--dsw-font-family, inherit)' },
        'data-local-suite-workspace-archives': '',
      }, [
        h('div', {
          key: 'head',
          style: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
        }, [
          h('span', { style: { fontSize: 12, fontWeight: 600, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 } }, `${t('archivedTitle')} · ${label}`),
          h(RefreshButton, {
            style: buttonStyle, label: t('archivedReload'), doneLabel: t('refreshed'),
            onClick: () => setRevision((value) => value + 1),
          }),
        ]),
        state === 'ready'
          ? h('div', { key: 'count', style: { padding: '4px 10px', fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t('archivedCount', { n: sessions.length }))
          : null,
        notice
          ? h('div', { key: 'notice', role: 'alert', style: { padding: '6px 10px', fontSize: 11, color: 'var(--dsw-alias-state-error-primary)' } }, notice)
          : null,
        state === 'loading'
          ? h('div', { key: 'loading', role: 'status', 'aria-busy': 'true', style: { padding: 14, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('archivedLoading'))
          : null,
        state === 'error'
          ? h('div', { key: 'error', role: 'alert', style: { padding: 14, fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, loadError || t('archivedFailure'))
          : null,
        state === 'ready' && sessions.length === 0
          ? h('div', { key: 'empty', style: { padding: 14, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('archivedEmpty'))
          : null,
        state === 'ready' && sessions.length > 0
          ? h('div', { key: 'list', style: { flex: 1, overflow: 'auto', padding: '4px 8px 12px' } },
            sessions.map((session) => h('div', {
              key: session.id,
              style: {
                display: 'flex', alignItems: 'center', gap: 8, padding: '8px 6px',
                borderBottom: '1px solid var(--dsw-alias-border-l1)',
              },
            }, [
              h('div', { style: { flex: 1, minWidth: 0 } }, [
                h('div', {
                  style: { fontSize: 12, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
                  title: session.title || session.id,
                }, session.title || session.id),
                h('div', { style: { fontSize: 10, color: 'var(--dsw-alias-label-secondary)', marginTop: 3 } },
                  session.createdAt ? new Date(session.createdAt).toLocaleString() : session.id),
              ]),
              h('button', {
                type: 'button', style: buttonStyle,
                disabled: restoring === session.id,
                onClick: () => restore(session),
              }, restoring === session.id ? t('archivedRestoring') : t('archivedRestore')),
            ]))) : null,
      ])
    }

    function resolveFolderPath(cwd, path) {
      const value = typeof path === 'string' ? path : ''
      if (value.startsWith('/') || /^[A-Za-z]:[/\\]/.test(value) || value.startsWith('\\\\')) return value
      if (typeof cwd !== 'string' || cwd === '') return value
      const separator = /^[A-Za-z]:\\/.test(cwd) ? '\\' : '/'
      return cwd.replace(/[/\\]+$/, '') + separator + value.replace(/^(?:\.?[/\\])+/, '')
    }

    function sessionDirectoryOf(ctx, sessionId) {
      try {
        const sessions = ctx.sessions
        const live = sessions?.binding?.(sessionId)?.session?.projections?.faceOf?.('workingDirectory')?.getSnapshot?.()
        if (typeof live === 'string' && live !== '') return live
        const state = sessions?.list?.getSnapshot?.()
        const values = state?.projectionsBySession?.[sessionId]?.values
        if (values !== undefined) {
          const projected = Reflect.get(values, 'workingDirectory')
          if (typeof projected === 'string') return projected
        }
        const row = state?.byId?.[sessionId]
        if (row !== undefined) {
          const projected = Reflect.get(row.projectionValues ?? {}, 'workingDirectory')
          if (typeof projected === 'string') return projected
          if (typeof row.cwd === 'string') return row.cwd
        }
      } catch {}
      return undefined
    }

    /** Same @path grammar DSH uses for folder picks, with a closed quote for spaces. */
    function folderMention(rawPath) {
      const normalized = String(rawPath ?? '').replace(/\\/g, '/').replace(/\/+$/, '')
      if (normalized === '') return undefined
      const path = normalized + '/'
      if (/[\u0000-\u001f\u007f-\u009f"]/u.test(path)) return undefined
      return /\s/u.test(path) ? `@"${path}"` : `@${path}`
    }

    function folderLabel(rawPath) {
      const normalized = String(rawPath ?? '').replace(/\\/g, '/').replace(/\/+$/, '')
      const name = normalized.split('/').filter(Boolean).pop() ?? normalized
      return name ? `${name}/` : normalized
    }

    function folderChatInput(ctx, sessionId) {
      const binding = ctx.sessions?.binding?.(sessionId)
      if (binding === undefined) return undefined
      const input = ctx.conversation?.input?.for?.(binding.ctx)
      if (input === undefined || typeof input.canInsertReferences !== 'function' || typeof input.addReferences !== 'function') return undefined
      const editable = () => ctx.sessions?.binding?.(sessionId) === binding && input.canInsertReferences() === true
      return { input, editable }
    }

    /** The row menu's "add to chat" action for a directory, when available. */
    function folderChatAction(ctx, sessionId, rawPath, t) {
      if (!getSettings().folderToChat || !getSuiteSwitch('folderChat')) return null
      const path = resolveFolderPath(sessionDirectoryOf(ctx, sessionId), rawPath)
      const mention = folderMention(path)
      const current = folderChatInput(ctx, sessionId)
      const enabled = mention !== undefined && current !== undefined && current.editable()
      return {
        id: 'addFolderToChat',
        label: t('addFolderToChat'),
        disabled: !enabled,
        onSelect: () => {
          if (mention === undefined || current === undefined || !current.editable()
            || !current.input.addReferences([{
              source: 'reference', ref: mention, label: folderLabel(path),
              appearance: 'folder', clipboardText: mention,
            }])) return
          current.input.focus()
        },
      }
    }

    function validEntryName(name) {
      if (typeof name !== 'string' || name.length === 0 || name.length > 255) return false
      if (name === '.' || name === '..') return false
      if (/[\u0000-\u001f/\\]/u.test(name)) return false
      if (/[. ]$/u.test(name)) return false
      return true
    }

    async function postJson(url, body) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(15000) : undefined,
      })
      const value = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(value.error || String(response.status))
      return value
    }

    const dialogStyle = {
      position: 'fixed', inset: 0, zIndex: 2147483006,
      background: 'var(--dsw-alias-bg-mask-1)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }
    const dialogCardStyle = {
      width: 'min(360px, calc(100vw - 32px))', boxSizing: 'border-box', padding: 18,
      borderRadius: 'var(--dsw-radius-lg)', border: '1px solid var(--dsw-alias-border-l2)',
      background: 'var(--dsw-alias-bg-overlay)', color: 'var(--dsw-alias-label-primary)',
      boxShadow: 'var(--dsw-elevation-prominent)', fontFamily: 'var(--dsw-font-family)',
    }
    const dialogButtonStyle = (primary) => ({
      padding: '7px 14px', font: 'inherit', fontSize: 12, cursor: 'pointer',
      borderRadius: 'var(--dsw-radius-sm)',
      border: '1px solid var(--dsw-alias-border-l2)',
      background: primary ? 'var(--dsw-alias-button-primary-fill)' : 'transparent',
      color: primary ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-label-primary)',
    })

    /** A compact dropdown used by both the top "New" button and each row's "⋯". */
    function MenuButton(props) {
      const { label, title, items, triggerStyle, rootStyle } = props
      const [open, setOpen] = useState(false)
      const [placement, setPlacement] = useState(null)
      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const menuRef = useRef(null)
      const place = () => {
        const trigger = triggerRef.current
        const menu = menuRef.current
        if (trigger === null) return
        const rect = trigger.getBoundingClientRect()
        const width = menu ? menu.offsetWidth : 164
        const height = menu ? menu.offsetHeight : 120
        const viewportW = window.innerWidth || document.documentElement.clientWidth || 1024
        const viewportH = window.innerHeight || document.documentElement.clientHeight || 768
        const left = Math.min(Math.max(8, rect.right - width), Math.max(8, viewportW - width - 8))
        const below = rect.bottom + 2
        const above = rect.top - height - 2
        const top = below + height <= viewportH - 8 || below < 8 ? below : Math.max(8, above)
        setPlacement({ left, top })
      }
      const focusItem = (index) => {
        const menu = menuRef.current
        if (menu === null) return
        const nodes = Array.from(menu.querySelectorAll('[role="menuitem"]:not([disabled])'))
        if (nodes.length === 0) return
        const next = ((index % nodes.length) + nodes.length) % nodes.length
        nodes[next].focus()
      }
      useEffect(() => {
        if (!open) { setPlacement(null); return undefined }
        place()
        focusItem(0)
        function onPointerDown(event) {
          if (rootRef.current !== null && !rootRef.current.contains(event.target)) setOpen(false)
        }
        function onKeyDown(event) {
          if (event.key === 'Escape') {
            event.stopPropagation()
            setOpen(false)
            triggerRef.current?.focus()
          }
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        window.addEventListener('resize', place)
        document.addEventListener('scroll', place, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
          window.removeEventListener('resize', place)
          document.removeEventListener('scroll', place, true)
        }
      }, [open])
      const itemStyle = (disabled) => ({
        display: 'block', width: '100%', boxSizing: 'border-box',
        padding: '6px 10px', border: 0, borderRadius: 'var(--dsw-radius-xs)',
        background: 'transparent', color: 'var(--dsw-alias-label-primary)',
        textAlign: 'left', cursor: disabled ? 'default' : 'pointer',
        font: 'inherit', fontSize: 12, whiteSpace: 'nowrap', opacity: disabled ? 0.5 : 1,
      })
      return h('span', {
        ref: rootRef,
        style: { position: 'relative', display: 'inline-flex', ...(rootStyle || {}) },
      }, [
        h('button', {
          ref: triggerRef,
          key: 'trigger', type: 'button', title: title || label, 'aria-label': title || label,
          'aria-haspopup': 'menu', 'aria-expanded': open,
          style: triggerStyle,
          onClick: (event) => { event.stopPropagation(); setOpen((value) => !value) },
          onKeyDown: (event) => {
            if (event.key === 'ArrowDown' || event.key === 'Down') {
              event.preventDefault()
              event.stopPropagation()
              setOpen(true)
            }
          },
        }, label),
        open
          ? h('div', {
            ref: menuRef, key: 'menu', role: 'menu',
            style: {
              position: 'fixed',
              left: placement ? placement.left : 0,
              top: placement ? placement.top : 0,
              visibility: placement ? 'visible' : 'hidden',
              zIndex: 2147483000, minWidth: 148, maxWidth: 260, maxHeight: '60vh', overflowY: 'auto',
              boxSizing: 'border-box', padding: 4,
              borderRadius: 'var(--dsw-radius-sm)', border: '1px solid var(--dsw-alias-border-l2)',
              background: 'var(--dsw-alias-bg-overlay)', color: 'var(--dsw-alias-label-primary)',
              boxShadow: 'var(--dsw-elevation-prominent)', fontFamily: 'var(--dsw-font-family)',
            },
            onKeyDown: (event) => {
              const nodes = menuRef.current
                ? Array.from(menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])')) : []
              const current = nodes.indexOf(document.activeElement)
              if (event.key === 'ArrowDown' || event.key === 'Down') {
                event.preventDefault(); focusItem(current + 1)
              } else if (event.key === 'ArrowUp' || event.key === 'Up') {
                event.preventDefault(); focusItem(current - 1)
              } else if (event.key === 'Home') {
                event.preventDefault(); focusItem(0)
              } else if (event.key === 'End') {
                event.preventDefault(); focusItem(nodes.length - 1)
              } else if (event.key === 'Tab') {
                setOpen(false)
                triggerRef.current?.focus()
              }
            },
          }, items.map((item) => h('button', {
            key: item.id, type: 'button', role: 'menuitem', disabled: item.disabled,
            'aria-label': item.label, tabIndex: -1,
            style: itemStyle(item.disabled),
            onClick: (event) => {
              event.stopPropagation()
              setOpen(false)
              if (!item.disabled && typeof item.onSelect === 'function') item.onSelect()
            },
          }, item.label)))
          : null,
      ])
    }

    /** Shared modal for create / rename (name input) and delete (confirmation). */
    function EntryDialog(props) {
      const { t, mode, initialName, busy, error, onSubmit, onCancel } = props
      const [name, setName] = useState(mode === 'rename' ? (initialName || '') : '')
      const inputRef = useRef(null)
      const confirmRef = useRef(null)
      const cardRef = useRef(null)
      const busyRef = useRef(busy)
      busyRef.current = busy
      const onCancelRef = useRef(onCancel)
      onCancelRef.current = onCancel
      useEffect(() => {
        const previous = document.activeElement
        if (mode === 'delete') confirmRef.current?.focus()
        else {
          const node = inputRef.current
          if (node !== null) {
            node.focus()
            if (mode === 'rename' && typeof node.select === 'function') node.select()
          }
        }
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (!busyRef.current) onCancelRef.current()
          } else if (event.key === 'Tab') {
            const card = cardRef.current
            const list = card ? Array.from(card.querySelectorAll('button, input')).filter((node) => !node.disabled) : []
            if (list.length === 0) return
            const first = list[0]
            const last = list[list.length - 1]
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('keydown', onKey, true)
          if (previous && previous !== document.body && typeof previous.focus === 'function' && document.contains(previous)) {
            try { previous.focus() } catch {}
          }
        }
      }, [mode])
      const title = mode === 'new-file' ? t('newFile')
        : mode === 'new-folder' ? t('newFolder')
          : mode === 'rename' ? t('rename') : t('delete')
      const confirm = () => {
        if (busyRef.current) return
        if (mode === 'delete') onSubmit(null)
        else {
          if (!validEntryName(name)) return
          onSubmit(name)
        }
      }
      const nameInvalid = mode !== 'delete' && name !== '' && !validEntryName(name)
      return h('div', {
        style: dialogStyle,
        onClick: () => { if (!busyRef.current) onCancel() },
      }, h('div', {
        ref: cardRef, role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
        style: dialogCardStyle,
        onClick: (event) => event.stopPropagation(),
      }, [
        h('div', { key: 'title', style: { fontSize: 14, fontWeight: 600, marginBottom: 12 } }, title),
        mode === 'delete'
          ? h('div', { key: 'body', style: { fontSize: 13, lineHeight: 1.6, overflowWrap: 'anywhere' } },
            t('deleteConfirm', { name: initialName }))
          : h('label', {
            key: 'body',
            style: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 },
          }, [
            h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, t('nameLabel')),
            h('input', {
              ref: inputRef, type: 'text', value: name,
              placeholder: t('namePlaceholder'), 'aria-label': t('nameLabel'),
              disabled: busy, 'aria-invalid': nameInvalid || undefined,
              style: {
                width: '100%', boxSizing: 'border-box', padding: '8px 10px',
                borderRadius: 'var(--dsw-radius-sm)', border: '1px solid var(--dsw-alias-border-l2)',
                background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
                caretColor: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 13,
              },
              onChange: (event) => setName(event.currentTarget.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') { event.preventDefault(); confirm() }
              },
            }),
            nameInvalid ? h('span', {
              role: 'alert', style: { fontSize: 11, color: 'var(--dsw-alias-state-error-primary)' },
            }, t('invalidName')) : null,
          ]),
        error
          ? h('div', {
            key: 'error', role: 'alert',
            style: { marginTop: 10, fontSize: 12, lineHeight: 1.5, color: 'var(--dsw-alias-state-error-primary)', overflowWrap: 'anywhere' },
          }, error)
          : null,
        h('div', { key: 'actions', style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 } }, [
          h('button', {
            key: 'cancel', type: 'button', disabled: busy,
            style: dialogButtonStyle(false),
            onClick: onCancel,
          }, t('cancel')),
          h('button', {
            ref: confirmRef, key: 'ok', type: 'button', disabled: busy || (mode !== 'delete' && !validEntryName(name)),
            style: dialogButtonStyle(true),
            onClick: confirm,
          }, busy ? t('busy') : t('confirm')),
        ]),
      ]))
    }

    /** Confirmation dialog for a delete launched from a context-menu action. */
    function DeleteOverlay(props) {
      const { t } = props
      const request = useSyncExternalStore(subscribeDelete, getDelete, getDelete)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const busyRef = useRef(false)
      useEffect(() => { setError('') }, [request])
      if (request === null) return null
      const submit = async () => {
        if (busyRef.current) return
        busyRef.current = true
        setBusy(true)
        setError('')
        try {
          await postJson(DELETE_PATH, { path: request.path })
          bumpTree()
          emitDelete(null)
        } catch (err) {
          setError(t('deleteFailed', { error: err instanceof Error ? err.message : String(err) }))
        } finally {
          busyRef.current = false
          setBusy(false)
        }
      }
      return h(EntryDialog, {
        t, mode: 'delete', initialName: request.name, busy, error,
        onSubmit: submit,
        onCancel: () => { if (!busyRef.current) emitDelete(null) },
      })
    }

    /** The body of the custom rightbar tab: one directory level of the chosen folder. */
    function FolderTree(props) {
      const { ctx, t } = props
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
      const menu = typeof props.useContextMenu === 'function' ? props.useContextMenu() : null
      const settings = useFolderSettings()
      useSyncExternalStore(subscribeSuiteSwitches, getSuiteSwitches, getSuiteSwitches)
      const info = typeof props.useTabInfo === 'function' ? props.useTabInfo() : undefined
      const params = (info && info.tab && info.tab.navigation && info.tab.navigation.params) || {}
      const root = params.path || ''
      const [path, setPath] = useState(root)
      const currentDirectoryTarget = menu !== null && sessionId !== ''
        ? { kind: 'directory', value: { sessionId, path } }
        : undefined
      const currentTriggerProps = menu !== null
        ? menu.getTriggerProps(currentDirectoryTarget)
        : {}
      const [entries, setEntries] = useState([])
      const [state, setState] = useState('loading')
      const [loadError, setLoadError] = useState('')
      const [serverTruncated, setServerTruncated] = useState(false)
      const [revision, setRevision] = useState(0)
      const [dialog, setDialog] = useState(null)
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState('')
      const [dialogError, setDialogError] = useState('')
      const busyRef = useRef(false)
      const treeVersion = useSyncExternalStore(subscribeTree, getTreeRevision, getTreeRevision)

      useEffect(() => { setPath(root) }, [root])

      useEffect(() => {
        if (typeof path !== 'string' || path.length === 0) { setState('error'); setLoadError(''); return undefined }
        const controller = new AbortController()
        setState('loading')
        setLoadError('')
        setServerTruncated(false)
        fetch('/api/local-suite/folder-list?path=' + encodeURIComponent(path), { signal: controller.signal })
          .then(async (response) => {
            const value = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(value.error || String(response.status))
            return value
          })
          .then((value) => {
            setEntries(Array.isArray(value.entries) ? value.entries : [])
            setServerTruncated(value.truncated === true)
            setState('ready')
          })
          .catch((error) => {
            if (controller.signal.aborted) return
            setEntries([])
            setLoadError(error instanceof Error ? error.message : String(error))
            setState('error')
          })
        return () => { controller.abort() }
      }, [ctx, path, revision, treeVersion])

      const join = (name) => path.replace(/[\\/]+$/, '') + (path.includes('\\') ? '\\' : '/') + name
      const parent = () => {
        const trimmed = path.replace(/[\\/]+$/, '')
        const cut = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
        if (cut < 0) return
        const next = trimmed.slice(0, cut)
        if (next === '') setPath(trimmed.slice(0, 1))
        else if (/^[A-Za-z]:$/.test(next)) setPath(next + (trimmed.includes('\\') ? '\\' : '/'))
        else setPath(next)
      }
      const open = (entry) => {
        if (entry.type === 'directory') setPath(join(entry.name))
      }
      const beginDialog = (mode, entry) => {
        if (busyRef.current || !settings.opsEnabled) return
        setNotice('')
        setDialogError('')
        setDialog({
          mode,
          path: entry ? join(entry.name) : path,
          name: entry ? String(entry.name) : '',
        })
      }
      const closeDialog = () => {
        if (busyRef.current) return
        setDialog(null)
        setDialogError('')
      }
      const submitDialog = async (name) => {
        if (busyRef.current || dialog === null) return
        const pendingDialog = dialog
        busyRef.current = true
        setBusy(true)
        setNotice('')
        setDialogError('')
        try {
          if (pendingDialog.mode === 'new-file' || pendingDialog.mode === 'new-folder') {
            await postJson(CREATE_PATH, {
              parent: pendingDialog.path,
              name,
              type: pendingDialog.mode === 'new-folder' ? 'directory' : 'file',
            })
            setNotice(t('created'))
          } else if (pendingDialog.mode === 'rename') {
            await postJson(RENAME_PATH, { path: pendingDialog.path, name })
            setNotice(t('renamed'))
          } else {
            await postJson(DELETE_PATH, { path: pendingDialog.path })
            setNotice(t('deleted'))
          }
          setDialog(null)
          setDialogError('')
          setRevision((value) => value + 1)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          const failed = pendingDialog.mode === 'rename' ? t('renameFailed', { error: message })
            : pendingDialog.mode === 'delete' ? t('deleteFailed', { error: message })
              : t('createFailed', { error: message })
          // Shown inside the still-open dialog: the tree's notice row sits
          // behind the modal overlay and could never be read there.
          setDialogError(failed)
        } finally {
          busyRef.current = false
          setBusy(false)
        }
      }
      const filtered = settings.showHidden
        ? entries
        : entries.filter((entry) => !String(entry.name).startsWith('.'))
      const sorted = sortEntries(filtered, settings.sort)
      const shown = sorted.slice(0, settings.maxEntries)
      const limited = sorted.length > shown.length
      const rowStyle = {
        display: 'flex', alignItems: 'center', gap: 8,
        padding: settings.compact ? '1px 2px' : '4px 2px',
        cursor: 'pointer', color: 'var(--dsw-alias-label-primary)',
        fontSize: settings.compact ? 11 : 12,
        lineHeight: settings.compact ? 1.35 : 1.5,
      }
      const toolButtonStyle = {
        display: 'inline-flex', alignItems: 'center', gap: 3,
        padding: '2px 6px', font: 'inherit', fontSize: 11, cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
        background: 'transparent', color: 'var(--dsw-alias-label-secondary)',
      }
      const rowActionStyle = {
        padding: '0 4px', font: 'inherit', fontSize: 12, cursor: 'pointer',
        border: 0, borderRadius: 'var(--dsw-radius-xs)', background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.4,
      }
      return h('div', {
        style: { boxSizing: 'border-box', padding: '8px 10px', overflow: 'auto', height: '100%', fontFamily: 'var(--dsw-font-family)' },
        'data-local-suite-folder': '',
      },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 } },
          path !== root ? h('button', {
            type: 'button', onClick: parent,
            style: { border: 0, background: 'transparent', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', font: 'inherit' },
          }, '← ' + t('up')) : null,
          h('span', {
            style: { color: 'var(--dsw-alias-label-secondary)', fontSize: 12, overflowWrap: 'anywhere', cursor: 'context-menu' },
            ...currentTriggerProps,
          },
            path === root ? (params.title || path) : path.split(/[\\/]/).filter(Boolean).pop()),
        ),
        settings.opsEnabled && state === 'ready'
          ? h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginBottom: 6 } },
            h(MenuButton, {
              label: '＋ ' + t('new'),
              title: t('new'),
              triggerStyle: toolButtonStyle,
              items: (() => {
                const items = [
                  { id: 'new-file', label: t('newFile'), onSelect: () => beginDialog('new-file', null) },
                  { id: 'new-folder', label: t('newFolder'), onSelect: () => beginDialog('new-folder', null) },
                ]
                const chat = folderChatAction(ctx, sessionId, path, t)
                if (chat !== null) items.push({ ...chat, label: t('addCurrentFolderToChat') })
                return items
              })(),
            }))
          : null,
        notice
          ? h('div', {
            key: 'notice', role: 'alert',
            style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', marginBottom: 4, overflowWrap: 'anywhere' },
          }, notice)
          : null,
        state === 'loading' ? h('div', { style: rowStyle }, t('loading')) : null,
        state === 'error'
          ? h('div', { style: rowStyle }, t('openFailed') + (loadError ? ' · ' + loadError : ''))
          : null,
        state === 'ready' && filtered.length === 0 ? h('div', { style: rowStyle }, t('empty')) : null,
        ...(state === 'ready' ? shown : []).map((entry) => {
          const entryPath = join(entry.name)
          const target = menu !== null && sessionId !== ''
            ? {
              kind: entry.type === 'directory' ? 'directory' : 'file',
              value: { sessionId, path: entryPath },
            }
            : undefined
          const keyboardOpen = (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return
            // Keys pressed on the row's own "⋯" button belong to that button.
            if (event.target !== event.currentTarget) return
            event.preventDefault()
            open(entry)
          }
          const interactive = entry.type === 'directory'
          const triggerProps = menu !== null
            ? menu.getTriggerProps(target, interactive ? { onKeyDown: keyboardOpen } : {})
            : {}
          if (!interactive) triggerProps.tabIndex = -1
          else if (triggerProps.tabIndex === undefined) triggerProps.tabIndex = 0
          return h('div', {
            key: entry.name, role: interactive ? 'button' : undefined, 'data-kind': entry.type,
            'data-entry': entry.name,
            style: { ...rowStyle, cursor: interactive ? 'pointer' : 'default' },
            ...triggerProps,
            onKeyDown: interactive ? (triggerProps.onKeyDown ?? keyboardOpen) : triggerProps.onKeyDown,
            onClick: interactive ? () => open(entry) : undefined,
          },
          h('span', { 'aria-hidden': 'true' }, entry.type === 'directory' ? '📁' : '📄'),
          h('span', { style: { minWidth: 0, overflowWrap: 'anywhere' } }, entry.name),
          settings.showSize && entry.type !== 'directory' && formatSize(entry.size)
            ? h('span', {
              style: {
                marginLeft: 'auto', color: 'var(--dsw-alias-label-secondary)',
                fontSize: settings.compact ? 10 : 11,
              },
            }, formatSize(entry.size))
            : null,
          settings.opsEnabled
            ? h(MenuButton, {
              key: 'ops',
              label: '⋯',
              title: t('actions'),
              triggerStyle: rowActionStyle,
              rootStyle: { marginLeft: settings.showSize && entry.type !== 'directory' ? 0 : 'auto' },
              items: (() => {
                const items = [
                  { id: 'rename', label: t('rename'), onSelect: () => beginDialog('rename', entry) },
                  { id: 'delete', label: t('delete'), onSelect: () => beginDialog('delete', entry) },
                ]
                if (entry.type === 'directory') {
                  const chat = folderChatAction(ctx, sessionId, entryPath, t)
                  if (chat !== null) items.push(chat)
                }
                return items
              })(),
            })
            : null,
          )
        }),
        state === 'ready' && shown.length > 0
          ? h('div', {
            style: { ...rowStyle, cursor: 'default', color: 'var(--dsw-alias-label-secondary)', marginTop: 4 },
          }, t('status', { shown: shown.length, total: filtered.length }))
          : null,
        state === 'ready' && limited
          ? h('div', {
            style: { ...rowStyle, cursor: 'default', color: 'var(--dsw-alias-label-secondary)' },
          }, t('truncated', { limit: settings.maxEntries }))
          : null,
        state === 'ready' && serverTruncated
          ? h('div', {
            style: { ...rowStyle, cursor: 'default', color: 'var(--dsw-alias-label-secondary)' },
          }, t('truncatedServer'))
          : null,
        dialog
          ? h(EntryDialog, {
            key: 'dialog',
            t,
            mode: dialog.mode,
            initialName: dialog.name,
            busy,
            error: dialogError,
            onSubmit: submitDialog,
            onCancel: closeDialog,
          })
          : null,
      )
    }

    return {
      inject: ['contextMenus', 'conversation', 'sessions', 'sidebarRight', 'slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const disposers = []
          try {
            disposers.push(ctx.locale.register(NS, dictionaries))
          } catch (error) {
            if (!/already has locale/.test(String(error))) throw error
          }
          return () => { for (const dispose of disposers) dispose() }
        }, 'show-files: dictionaries')
        const t = ctx.locale.bind(NS)

        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register(
          { name: 'contextMenu.icon', key: ICON_KEY },
          () => h(FolderIcon, { size: 16 }),
        ))
        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register(
          { name: 'contextMenu.icon', key: DELETE_ICON_KEY },
          () => h(TrashIcon, { size: 16 }),
        ))
        ctx.slots.inject('shell.overlay', () => ctx.slots.register(
          { name: 'shell.overlay', id: 'local-suite.show-files.delete', order: 322, locale: NS },
          () => h(DeleteOverlay, { t }),
        ))

        if (suite && typeof suite.registerSettingsSection === 'function') {
          const disposeSection = suite.registerSettingsSection({
            id: 'folder-tree',
            order: 10,
            title: () => t('settingsNav'),
            render: (props) => h(FolderSettings, { ...props, t }),
          })
          ctx.effect(() => disposeSection, 'show-files: settings section')
        }

        ctx.inject(['sidebarRightTabs'], (scope) => {
          scope.effect(() => scope.sidebarRightTabs.register({
            id: FOLDER_ID,
            kind: FOLDER_KIND,
            title: () => t('title'),
          }), 'show-files: folder tab type')
          scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register(
            { name: 'sidebar.right.pane.tab', key: FOLDER_ID, locale: NS },
            (slotProps) => h(FolderTree, { ...slotProps, ctx, t }),
          ))
          scope.effect(() => scope.sidebarRightTabs.register({
            id: ARCHIVE_ID,
            kind: ARCHIVE_KIND,
            title: () => t('archivedTitle'),
          }), 'show-files: workspace archives tab type')
          scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register(
            { name: 'sidebar.right.pane.tab', key: ARCHIVE_ID, locale: NS },
            (slotProps) => h(WorkspaceArchives, {
              workspaceId: slotProps.params?.workspaceId,
              path: slotProps.params?.path,
              title: slotProps.params?.title,
              ctx, t,
            }),
          ))
        })

        const services = { sidebarRight: ctx.sidebarRight, ctx }
        const filterStore = archivedFilterStore(ctx)
        if (filterStore !== null) {
          ctx.effect(() => filterStore.subscribe(() => {
            if (filterStore.getSnapshot() !== 'show') clearArchivedScope()
          }), 'show-files: archived scope cleanup')
        }
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.show-files',
          target: 'workspace',
          order: 190,
          resolve: (target) => [{
            id: 'showFiles',
            label: t('menu'),
            icon: { key: ICON_KEY },
            failureLabel: t('failure'),
            run: () => showWorkspaceFiles(target, services),
          }].filter(() => getSettings().menuEnabled),
        }), 'show-files: workspace menu')
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.show-workspace-archives',
          target: 'workspace',
          order: 191,
          observe: () => [suiteSwitchStore, ...(filterStore ? [filterStore] : [])],
          resolve: (target) => {
            if (!getSettings().archivedMenuEnabled || !getSuiteSwitch('workspaceArchives')) return []
            const showingArchived = filterStore !== null && filterStore.getSnapshot() !== 'default'
            return [{
              id: showingArchived ? 'hideWorkspaceArchives' : 'showWorkspaceArchives',
              label: showingArchived ? t('hideArchivedMenu') : t('archivedMenu'),
              icon: { key: ICON_KEY },
              failureLabel: t('archivedFailure'),
              run: () => showingArchived ? hideSystemArchivedView(ctx) : showWorkspaceArchives(target, services),
            }]
          },
        }), 'show-files: workspace archives menu')
        // DSH's built-in reference plugin contributes "add to chat" only for
        // the `file` target, so a directory right-click had no such action.
        // Register it on the shared directory target so every directory row —
        // in the built-in workspace tree and in our own folder pane — offers it.
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.folder-to-chat',
          target: 'directory',
          order: 300,
          observe: () => [ctx.locale, suiteSwitchStore],
          resolve: (target) => {
            if (!getSettings().folderToChat || !getSuiteSwitch('folderChat')) return []
            const path = resolveFolderPath(sessionDirectoryOf(ctx, target.sessionId), target.path)
            const mention = folderMention(path)
            const current = folderChatInput(ctx, target.sessionId)
            return [{
              id: 'addFolderToChat',
              label: t('addFolderToChat'),
              icon: { key: ICON_KEY },
              disabled: mention === undefined || current === undefined || !current.editable(),
              failureLabel: t('addToChatFailed'),
              run: () => {
                if (mention === undefined || current === undefined || !current.editable()
                  || !current.input.addReferences([{
                    source: 'reference', ref: mention, label: folderLabel(path),
                    appearance: 'folder', clipboardText: mention,
                  }])) throw new Error('Folder reference insertion unavailable')
                current.input.focus()
              },
            }]
          },
        }), 'show-files: directory add-to-chat menu')
        // Right-click delete on both directory and file targets. The action
        // opens a confirmation dialog instead of deleting immediately, since
        // removal is recursive and cannot be undone.
        const deleteResolve = (target) => {
          if (!getSettings().deleteEnabled) return []
          const path = resolveFolderPath(sessionDirectoryOf(ctx, target.sessionId), target.path)
          if (typeof path !== 'string' || path === '') return []
          const name = path.replace(/\\/g, '/').replace(/\/+$/, '').split('/').filter(Boolean).pop() || path
          return [{
            id: 'deleteEntry',
            label: t('delete'),
            icon: { key: DELETE_ICON_KEY },
            danger: true,
            failureLabel: t('deleteMenuFailed'),
            run: () => emitDelete({ path, name }),
          }]
        }
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.delete-directory',
          target: 'directory',
          order: 310,
          observe: () => [ctx.locale],
          resolve: deleteResolve,
        }), 'show-files: directory delete menu')
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.delete-file',
          target: 'file',
          order: 310,
          observe: () => [ctx.locale],
          resolve: deleteResolve,
        }), 'show-files: file delete menu')
      },
    }
    }
    features.push(['workspace-show-files', make_workspace_show_files])

    // ==================== 域 5：可编辑文件预览 ====================
    // ---- feature: editable file preview ----
    function make_file_editor(require, suite) {
      const React = require('react')
      const h = React.createElement
      const { useState, useEffect, useMemo, useRef, useSyncExternalStore } = React
      const NS = 'local-suite-file-editor'
      const EDITOR_ID = 'local-suite-editable-file'
      const TEXT_TAB_ID = '@deepseek-ai/dsh-client-ui-sidebar-documentpreview'
      const SETTINGS_KEY = 'dsh-local-suite:file-editor:v1'
      const DEFAULTS = Object.freeze({ enabled: true, scope: 'all', backupOnSave: true, maxMB: 4, previewFirst: true })
      const TEXT_EXT = [
        'txt', 'md', 'markdown', 'mdx', 'json', 'jsonc', 'json5', 'geojson',
        'yaml', 'yml', 'toml', 'ini', 'conf', 'properties', 'csv', 'tsv',
        'env', 'log', 'gitignore', 'dockerfile', 'makefile', 'lock',
      ]
      const CODE_EXT = [
        'html', 'htm', 'svg', 'xml', 'css', 'scss', 'less', 'sass',
        'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'rs', 'go', 'java',
        'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'rb', 'sh', 'bash', 'zsh',
        'ps1', 'bat', 'cmd', 'sql', 'graphql', 'vue', 'svelte',
      ]

      const dictionaries = {
        zh: {
          settingsNav: '文件编辑',
          settingsDesc: '这些选项控制右侧栏打开文本文件后的只读预览与编辑模式，不会改变 DSH 内置的文件树或其他预览器。',
          enabled: '启用可编辑文件预览',
          enabledHint: '关闭后，文本文件继续由 DSH 内置预览器打开。',
          previewFirst: '默认只读预览',
          previewHint: '打开文件时先以只读方式预览，点「编辑」进入可编辑状态后再保存；关闭则打开即可直接编辑。',
          previewMode: '预览（只读）',
          editMode: '编辑中',
          edit: '编辑',
          exitEdit: '退出编辑',
          backToPreview: '返回预览',
          editTitle: '切换到文件编辑模式',
          scope: '可编辑格式范围',
          scopeText: '文本与数据格式',
          scopeAll: '文本 + 代码格式',
          backupOnSave: '保存前生成 .bak 备份',
          backupHint: '每次保存都会在同目录写入一个 .bak 文件，便于回滚。',
          maxMB: '最大可编辑文件大小',
          reset: '恢复默认',
          detected: '识别格式：{type}',
          dirty: '未保存',
          clean: '已保存',
          loading: '读取文件中…',
          save: '保存',
          saving: '保存中…',
          saved: '已保存',
          reload: '重新读取',
          validateJson: 'JSON 格式有误：{error}',
          tooLarge: '文件超过设置的大小上限，未进入编辑模式。',
          failed: '读取失败：{error}',
          saveFailed: '保存失败：{error}',
          conflict: '文件已被其他程序修改，请先重新读取。',
          undoHint: '按 Ctrl / ⌘ + S 保存',
          previewName: '文件编辑',
        },
        en: {
          settingsNav: 'File editing',
          settingsDesc: 'Configure the read-only preview and edit mode for text files in the right sidebar. DSH’s file tree and other previewers are unchanged.',
          enabled: 'Enable editable file preview',
          enabledHint: 'When off, DSH’s built-in preview handles text files.',
          previewFirst: 'Open in read-only preview first',
          previewHint: 'Open files as a read-only preview and switch to editing with the Edit button; turn off to edit immediately.',
          previewMode: 'Preview (read-only)',
          editMode: 'Editing',
          edit: 'Edit',
          exitEdit: 'Exit edit',
          backToPreview: 'Back to preview',
          editTitle: 'Switch to file editing mode',
          scope: 'Editable formats',
          scopeText: 'Text and data formats',
          scopeAll: 'Text plus code formats',
          backupOnSave: 'Create a .bak before saving',
          backupHint: 'Write a sibling .bak file on every save so you can roll back.',
          maxMB: 'Maximum editable file size',
          reset: 'Restore defaults',
          detected: 'Detected: {type}',
          dirty: 'Unsaved',
          clean: 'Saved',
          loading: 'Loading file…',
          save: 'Save',
          saving: 'Saving…',
          saved: 'Saved',
          reload: 'Reload',
          validateJson: 'Invalid JSON: {error}',
          tooLarge: 'The file exceeds the configured size limit and was not opened for editing.',
          failed: 'Read failed: {error}',
          saveFailed: 'Save failed: {error}',
          conflict: 'The file changed elsewhere. Reload before saving.',
          undoHint: 'Press Ctrl / ⌘ + S to save',
          previewName: 'File editor',
        },
      }

      function normalizeEditorSettings(raw) {
        const value = raw !== null && typeof raw === 'object' ? raw : {}
        const max = Number(value.maxMB)
        return {
          enabled: value.enabled !== false,
          scope: value.scope === 'text' ? 'text' : 'all',
          backupOnSave: value.backupOnSave !== false,
          previewFirst: value.previewFirst !== false,
          maxMB: Number.isFinite(max) ? Math.max(1, Math.min(8, Math.round(max))) : DEFAULTS.maxMB,
        }
      }
      function readEditorSettings() {
        try {
          const raw = localStorage.getItem(SETTINGS_KEY)
          return normalizeEditorSettings(raw === null ? null : JSON.parse(raw))
        } catch {
          return { ...DEFAULTS }
        }
      }
      let editorSettings = null
      const editorListeners = new Set()
      function getEditorSettings() {
        if (editorSettings === null) editorSettings = readEditorSettings()
        return editorSettings
      }
      function subscribeEditorSettings(listener) {
        editorListeners.add(listener)
        return () => { editorListeners.delete(listener) }
      }
      function commitEditorSettings(patch) {
        const next = normalizeEditorSettings({ ...getEditorSettings(), ...patch })
        editorSettings = next
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch {}
        for (const listener of [...editorListeners]) {
          try { listener() } catch {}
        }
        return next
      }
      function useEditorSettings() {
        return useSyncExternalStore(subscribeEditorSettings, getEditorSettings, getEditorSettings)
      }

      function partsOfAddress(address) {
        try {
          const body = String(address).slice('dsh-resource://file/'.length).split(/[?#]/)[0]
          const [scope, ...rest] = body.split('/')
          if (scope !== 'session') return null
          const [, ...segments] = rest
          const path = segments.map(decodeURIComponent).join('/')
          return { path, name: path.slice(path.lastIndexOf('/') + 1) }
        } catch {
          return null
        }
      }

      function detectType(name) {
        const extension = String(name).split('.').pop().toLowerCase()
        if (['md', 'markdown', 'mdx'].includes(extension)) return 'Markdown'
        if (['json', 'jsonc', 'json5', 'geojson'].includes(extension)) return 'JSON'
        if (['yaml', 'yml'].includes(extension)) return 'YAML'
        if (['toml', 'ini', 'conf', 'properties', 'env'].includes(extension)) return '配置'
        if (['csv', 'tsv'].includes(extension)) return '表格文本'
        if (['html', 'htm', 'svg', 'xml', 'vue', 'svelte'].includes(extension)) return 'HTML / XML'
        if (['css', 'scss', 'less', 'sass'].includes(extension)) return 'CSS'
        if (['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx'].includes(extension)) return 'JavaScript / TypeScript'
        if (extension === 'py') return 'Python'
        if (['sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd'].includes(extension)) return 'Shell'
        if (extension === 'sql') return 'SQL'
        return extension === String(name).toLowerCase() ? name : extension.toUpperCase() || '纯文本'
      }

      function validateText(text, name, t) {
        if (!/\.(json|geojson)$/i.test(String(name)) || text.trim() === '') return ''
        try {
          JSON.parse(text)
          return ''
        } catch (error) {
          return t('validateJson', { error: error instanceof Error ? error.message : String(error) })
        }
      }

      // Unsaved drafts survive tab switches: the shared document preview remounts a
      // renderer body when its tab is shown again, so React state alone is lost.
      // Keyed per tab (not per file) so two tabs viewing the same file never
      // overwrite each other's edits; released when the tab's lifetime signal aborts.
      const editorDrafts = new Map()
      // Viewer-switch controls captured from the native document preview body,
      // keyed by tab id. They let the "编辑" toolbar button switch this tab to
      // the file editor and let the editor return to the format-native preview.
      const viewerControls = new Map()
      function viewerControlKey(sessionId, tabId) {
        return tabId === undefined || tabId === null ? null : String(sessionId ?? '') + ':' + String(tabId)
      }
      function getViewerControl(sessionId, tabId) {
        const key = viewerControlKey(sessionId, tabId)
        return key === null ? undefined : viewerControls.get(key)
      }

      function EditableFileBody(props) {
        const { t, content, resourceAddress, scrollportRef, useTabInfo, sessionId } = props
        const settings = useEditorSettings()
        const tabInfo = typeof useTabInfo === 'function' ? useTabInfo() : null
        const tab = tabInfo && tabInfo.tab ? tabInfo.tab : null
        const draftKey = tab && tab.id !== undefined && tab.id !== null
          ? 'tab:' + String(sessionId ?? '') + ':' + String(tab.id)
          : 'address:' + String(resourceAddress)
        const parts = useMemo(() => partsOfAddress(resourceAddress), [resourceAddress])
        const type = parts ? detectType(parts.name) : '文本'
        const revision = content !== null && typeof content === 'object' && content.kind === 'renderer'
          && Number.isFinite(content.revision)
          ? content.revision
          : null
        const held = revision === null ? null : editorDrafts.get(draftKey)
        // Switching viewers bumps the document revision; keep a draft with
        // unsaved edits across that round trip instead of reloading from disk.
        const restored = held && held.address === resourceAddress
          && (held.revision === revision || held.text !== held.original) ? held : null
        const manualEditor = getViewerControl(sessionId, tab?.id)?.manualEditor === true
        const [text, setText] = useState(restored ? restored.text : '')
        const [original, setOriginal] = useState(restored ? restored.original : '')
        const [version, setVersion] = useState(restored ? restored.version : null)
        const [file, setFile] = useState(restored ? restored.file : null)
        const [state, setState] = useState(restored ? 'ready' : 'loading')
        const [notice, setNotice] = useState('')
        const [noticeKind, setNoticeKind] = useState('info')
        const [saving, setSaving] = useState(false)
        const [editing, setEditing] = useState(
          restored ? restored.editing === true : (manualEditor || !settings.previewFirst),
        )
        const editingRef = useRef(editing)
        editingRef.current = editing
        const loadedRevisionRef = useRef(restored ? restored.revision : null)
        const savingRef = useRef(false)
        const mountedRef = useRef(false)
        useEffect(() => {
          mountedRef.current = true
          return () => { mountedRef.current = false }
        }, [])
        // Latest editor text, so an in-flight save never rolls the draft back to
        // the text that was submitted while the user kept typing.
        const textRef = useRef(text)
        textRef.current = text
        const gutterRef = useRef(null)
        const areaRef = useRef(null)
        const dirty = text !== original
        const issue = validateText(text, parts?.name ?? '', t)
        const tooLarge = file !== null && file.size !== null && file.size > settings.maxMB * 1024 * 1024

        useEffect(() => {
          if (typeof scrollportRef !== 'function') return undefined
          scrollportRef(areaRef.current)
          return () => scrollportRef(null)
        }, [scrollportRef, editing, state])

        useEffect(() => {
          if (editing && state === 'ready' && areaRef.current && typeof areaRef.current.focus === 'function') {
            areaRef.current.focus()
          }
        }, [editing, state])

        // Release this tab's draft when the tab closes.
        useEffect(() => {
          const signal = tab ? tab.signal : null
          if (!signal || typeof signal.addEventListener !== 'function') return undefined
          const forget = () => { editorDrafts.delete(draftKey) }
          if (signal.aborted) { forget(); return undefined }
          signal.addEventListener('abort', forget, { once: true })
          return () => signal.removeEventListener('abort', forget)
        }, [tab, draftKey])

        useEffect(() => {
          if (revision === null) {
            setState('error')
            setNoticeKind('error')
            setNotice(t('failed', { error: 'the preview did not provide a document revision' }))
            return undefined
          }
          // A draft restored from this same revision is already the displayed
          // content; refetching would silently discard unsaved edits.
          const draft = editorDrafts.get(draftKey)
          if (draft && draft.address === resourceAddress
            && (draft.revision === revision || draft.text !== draft.original)) return undefined
          let cancelled = false
          setState('loading')
          setNotice('')
          fetch('/api/local-suite/session-file?address=' + encodeURIComponent(resourceAddress))
            .then((response) => response.json().catch(() => ({})).then((value) => response.ok ? value : Promise.reject(new Error(value.error || String(response.status)))))
            .then((value) => {
              if (cancelled) return
              const next = {
                address: resourceAddress, revision, text: value.content, original: value.content,
                version: value.version, file: value, state: 'ready', editing: editingRef.current,
              }
              loadedRevisionRef.current = revision
              editorDrafts.set(draftKey, next)
              setText(value.content)
              setOriginal(value.content)
              setVersion(value.version)
              setFile(value)
              setState('ready')
              content.loaded(value.version)
            })
            .catch((error) => {
              if (cancelled) return
              editorDrafts.delete(draftKey)
              setState('error')
              setNoticeKind('error')
              setNotice(t('failed', { error: error instanceof Error ? error.message : String(error) }))
              content.failed()
            })
          return () => { cancelled = true }
        }, [revision, resourceAddress, draftKey, t])

        function changeText(next) {
          setText(next)
          if (restored !== null || state === 'ready') {
            const revisionOfDraft = loadedRevisionRef.current
            if (revisionOfDraft !== null) {
              editorDrafts.set(draftKey, {
                address: resourceAddress, revision: revisionOfDraft, text: next,
                original, version, file, state: 'ready', editing: editingRef.current,
              })
            }
          }
        }

        function startEdit() {
          if (state !== 'ready' || tooLarge) return
          setEditing(true)
          setNotice('')
          setNoticeKind('info')
        }

        function stopEdit() {
          setEditing(false)
          setText(original)
          setNotice('')
          setNoticeKind('info')
          const revisionOfDraft = loadedRevisionRef.current
          if (revisionOfDraft !== null) {
            editorDrafts.set(draftKey, {
              address: resourceAddress, revision: revisionOfDraft, text: original, original,
              version, file, state: 'ready', editing: false,
            })
          }
        }

        async function save() {
          if (!editing || savingRef.current || state !== 'ready' || tooLarge || !dirty || issue) return
          savingRef.current = true
          setSaving(true)
          setNotice('')
          // Capture the submitted text: the user may keep typing while the request is in flight.
          const submitted = text
          const submittedRevision = revision
          try {
            const response = await fetch('/api/local-suite/session-file-save', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                address: resourceAddress,
                content: submitted,
                version,
                backup: settings.backupOnSave,
              }),
            })
            const value = await response.json().catch(() => ({}))
            if (!response.ok) {
              if (response.status === 409) throw new Error(t('conflict'))
              throw new Error(value.error || String(response.status))
            }
            const savedVersion = value.version
            const sameRevision = loadedRevisionRef.current === submittedRevision
            if (sameRevision && mountedRef.current) {
              loadedRevisionRef.current = submittedRevision
              editorDrafts.set(draftKey, {
                address: resourceAddress, revision: submittedRevision, text: textRef.current, original: submitted,
                version: savedVersion, file, state: 'ready', editing: editingRef.current,
              })
              setVersion(savedVersion)
              setOriginal(submitted)
              content.loaded(value.version)
            } else if (!sameRevision && typeof content.reload === 'function') {
              // The document was reloaded while the save was in flight: the local
              // state now belongs to a different revision, so reading it back is
              // the only way to keep text, original text and version consistent.
              content.reload()
            }
            // A closed tab (unmounted) never gets its released draft resurrected.
            setNoticeKind('info')
            setNotice(t('saved') + (value.backupPath ? ' · .bak' : ''))
          } catch (error) {
            if (mountedRef.current) {
              setNoticeKind('error')
              setNotice(t('saveFailed', { error: error instanceof Error ? error.message : String(error) }))
            }
          } finally {
            savingRef.current = false
            setSaving(false)
          }
        }

        const lineCount = text.length === 0 ? 1 : text.split('\n').length
        const button = (label, onClick, disabled) => ({
          type: 'button', onClick, disabled,
          style: {
            padding: '4px 9px', font: 'inherit', fontSize: 11, cursor: disabled ? 'default' : 'pointer',
            border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)',
            background: 'transparent', color: 'var(--dsw-alias-label-primary)', opacity: disabled ? 0.5 : 1,
          },
        })

        return h('div', {
          style: {
            display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box',
            fontFamily: 'var(--dsw-font-family, inherit)',
          },
          'data-local-suite-file-editor': '',
        }, [
          h('div', {
            key: 'toolbar',
            style: {
              display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8,
              padding: '6px 8px', borderBottom: '1px solid var(--dsw-alias-border-l1)',
            },
          }, [
            h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t('detected', { type })),
            h('span', { style: { fontSize: 11, opacity: 0.8 } },
              editing ? (dirty ? t('dirty') : t('editMode')) : t('previewMode')),
            h('span', { style: { flex: 1 } }),
            // Reload stays available after a failed read (the only way to retry) and
            // when the preview supplied no revision (content.reload is then absent).
            h('button', button(t('reload'), () => { if (typeof content.reload === 'function') content.reload() }, typeof content.reload !== 'function' || state === 'loading'), t('reload')),
            manualEditor
              ? h('button', button(t('backToPreview'), () => getViewerControl(sessionId, tab?.id)?.selectPreview?.(), false), t('backToPreview'))
              : (editing
                ? h('button', button(t('exitEdit'), stopEdit, state !== 'ready'), t('exitEdit'))
                : h('button', button(t('edit'), startEdit, state !== 'ready' || tooLarge), t('edit'))),
            editing
              ? h('button', button(saving ? t('saving') : t('save'), save, !dirty || saving || !!issue || tooLarge), saving ? t('saving') : t('save'))
              : null,
          ]),
          notice
            ? h('div', {
              key: 'notice',
              role: issue || noticeKind === 'error' ? 'alert' : 'status',
              style: { padding: '5px 8px', fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
            }, notice) : null,
          editing && issue
            ? h('div', {
              key: 'issue', role: 'alert',
              style: { padding: '5px 8px', fontSize: 11, color: 'var(--dsw-alias-state-error-primary)' },
            }, issue) : null,
          editing && tooLarge
            ? h('div', { key: 'large', style: { padding: 12, fontSize: 12 } }, t('tooLarge')) : null,
          state === 'loading'
            ? h('div', { key: 'loading', role: 'status', 'aria-busy': 'true', style: { padding: 12, fontSize: 12 } }, t('loading')) : null,
          state === 'ready' && !tooLarge
            ? h('div', {
              key: 'editor',
              style: { display: 'flex', flex: 1, minHeight: 0, borderTop: '1px solid var(--dsw-alias-border-l1)' },
            }, [
              h('pre', {
                key: 'gutter', ref: gutterRef, 'aria-hidden': 'true',
                style: {
                  margin: 0, padding: '8px 6px', width: 44, overflow: 'hidden', textAlign: 'right',
                  borderRight: '1px solid var(--dsw-alias-border-l1)',
                  color: 'var(--dsw-alias-label-tertiary)', fontSize: 12, lineHeight: '18px',
                  fontFamily: 'var(--dsw-font-family-monospace, monospace)',
                },
              }, Array.from({ length: lineCount }, (_, index) => String(index + 1)).join('\n')),
              editing
                ? h('textarea', {
                  key: 'area', ref: areaRef, value: text, spellCheck: false, wrap: 'off',
                  'aria-label': parts ? parts.name : t('previewName'),
                  'aria-invalid': issue ? true : undefined,
                  style: {
                    flex: 1, minWidth: 0, resize: 'none', border: 0, outline: 'none',
                    padding: '8px 10px', background: 'var(--dsw-alias-bg-layer-1)',
                    color: 'var(--dsw-alias-label-primary)',
                    fontSize: 12, lineHeight: '18px', tabSize: 2,
                    fontFamily: 'var(--dsw-font-family-monospace, monospace)',
                  },
                  onChange: (event) => changeText(event.target.value),
                  onScroll: (event) => {
                    if (gutterRef.current !== null) gutterRef.current.scrollTop = event.currentTarget.scrollTop
                  },
                  onKeyDown: (event) => {
                    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
                      event.preventDefault()
                      void save()
                    }
                  },
                })
                : h('pre', {
                  key: 'preview', ref: areaRef, tabIndex: 0,
                  'data-local-suite-file-preview': '',
                  'aria-label': parts ? parts.name : t('previewName'),
                  'aria-readonly': 'true',
                  style: {
                    flex: 1, minWidth: 0, margin: 0, overflow: 'auto', whiteSpace: 'pre',
                    padding: '8px 10px', background: 'var(--dsw-alias-bg-layer-1)',
                    color: 'var(--dsw-alias-label-primary)',
                    fontSize: 12, lineHeight: '18px', tabSize: 2,
                    fontFamily: 'var(--dsw-font-family-monospace, monospace)',
                  },
                  onScroll: (event) => {
                    if (gutterRef.current !== null) gutterRef.current.scrollTop = event.currentTarget.scrollTop
                  },
                }, text),
            ]) : null,
          editing && state === 'ready' && !tooLarge
            ? h('div', { key: 'hint', style: { padding: '4px 8px', fontSize: 10, opacity: 0.7 } }, t('undoHint')) : null,
        ])
      }

      function EditorToggle(props) {
        return h('label', {
          style: {
            display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0',
            borderBottom: '1px solid var(--dsw-alias-border-l1)', cursor: 'pointer',
          },
        }, [
          h(SuiteSwitch, {
            setting: props.setting, checked: props.checked,
            onChange: props.onChange,
          }),
          h('span', { style: { display: 'flex', flexDirection: 'column', gap: 2 } }, [
            h('span', { style: { fontSize: 13 } }, props.label),
            h('span', { style: { fontSize: 11, opacity: 0.75 } }, props.hint),
          ]),
        ])
      }

      function EditorSettings(props) {
        const { t } = props
        const settings = useEditorSettings()
        const select = (setting, label, value, options, onChange) => h('label', {
          style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
        }, [
          h('span', { style: { fontSize: 13 } }, label),
          h('select', {
            'data-setting': setting, value: String(value), 'aria-label': label,
            style: { padding: '5px 8px', font: 'inherit', fontSize: 12, border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)' },
            onChange: (event) => onChange(event.target.value),
          }, options.map(([optionValue, optionLabel]) => h('option', { key: optionValue, value: String(optionValue) }, optionLabel))),
        ])
        return h('div', {
          style: { display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720 },
          'data-local-suite-file-editor-settings': '',
        }, [
          h('div', { style: { fontSize: 12, lineHeight: 1.6, opacity: 0.8, paddingBottom: 8 } }, t('settingsDesc')),
          h(EditorToggle, {
            setting: 'enabled', label: t('enabled'), hint: t('enabledHint'), checked: settings.enabled,
            onChange: (value) => commitEditorSettings({ enabled: value }),
          }),
          h(EditorToggle, {
            setting: 'previewFirst', label: t('previewFirst'), hint: t('previewHint'), checked: settings.previewFirst,
            onChange: (value) => commitEditorSettings({ previewFirst: value }),
          }),
          select('scope', t('scope'), settings.scope,
            [['text', t('scopeText')], ['all', t('scopeAll')]],
            (value) => commitEditorSettings({ scope: value })),
          h(EditorToggle, {
            setting: 'backupOnSave', label: t('backupOnSave'), hint: t('backupHint'),
            checked: settings.backupOnSave,
            onChange: (value) => commitEditorSettings({ backupOnSave: value }),
          }),
          select('maxMB', t('maxMB'), settings.maxMB,
            [1, 2, 4, 8].map((value) => [value, `${value} MB`]),
            (value) => commitEditorSettings({ maxMB: Number(value) })),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', paddingTop: 10 } },
            h('button', {
              type: 'button',
              style: { padding: '6px 12px', font: 'inherit', fontSize: 12, cursor: 'pointer', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)', background: 'transparent', color: 'var(--dsw-alias-label-primary)' },
              onClick: () => commitEditorSettings(DEFAULTS),
            }, t('reset'))),
        ])
      }

      return {
        inject: ['slots', 'locale'],
        apply(ctx) {
          ctx.effect(() => {
            const disposers = []
            try { disposers.push(ctx.locale.register(NS, dictionaries)) }
            catch (error) { if (!/already has locale/.test(String(error))) throw error }
            return () => { for (const dispose of disposers) dispose() }
          }, 'file-editor: dictionaries')
          const t = ctx.locale.bind(NS)

          ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register(
            { name: 'sidebar.right.tab.document', key: EDITOR_ID, locale: NS },
            (props) => h(EditableFileBody, { ...props, t }),
          ))

          ctx.inject(['documentPreviews'], (scope) => {
            let disposePreview = null
            const sync = () => {
              if (disposePreview !== null) {
                const dispose = disposePreview
                disposePreview = null
                dispose()
              }
              const settings = getEditorSettings()
              if (!settings.enabled) return
              const extensions = settings.scope === 'text' ? TEXT_EXT : [...TEXT_EXT, ...CODE_EXT]
              disposePreview = scope.documentPreviews.register({
                id: EDITOR_ID,
                extensions,
                // Same rank as DSH's built-in renderers; because our plugin
                // registers later, native previews (Markdown, CSV, code, HTML,
                // Office, images, PDF) win automatic selection and this editor
                // is offered in the viewer menu / via the "编辑" toolbar button.
                priority: 'builtin',
                title: () => t('previewName'),
                loading: 'renderer',
                // The editor keeps long lines unwrapped so the line-number gutter
                // always matches the textarea rows; the toolbar wrap toggle is hidden.
                wrap: false,
              })
            }
            ctx.effect(() => {
              sync()
              const unsubscribe = subscribeEditorSettings(sync)
              return () => {
                unsubscribe()
                if (disposePreview !== null) disposePreview()
              }
            }, 'file-editor: document preview')
          })

          // Wrap the native document body to add an "编辑" button to its toolbar
          // and expose viewer switching to the editor body.
          const wrappedTextPreviews = new WeakMap()
          const patchedTextPreviews = new Set()
          const patchTextPreview = () => {
            let entries = []
            try { entries = ctx.slots.entries('sidebar.right.pane.tab') || [] } catch { return }
            const entry = entries.find(item => item && item.options && item.options.key === TEXT_TAB_ID)
            if (!entry || typeof entry.component !== 'function') return
            const record = wrappedTextPreviews.get(entry)
            if (record && entry.component === record.wrapper) return
            const Original = record && entry.component === record.original ? record.original : entry.component
            function LocalSuiteTextPreview(props) {
              const tabId = props?.tab?.id
              const key = viewerControlKey(props?.sessionId, tabId)
              const rendererId = typeof props?.useStore === 'function' && tabId !== undefined
                ? props.useStore(state => state.byTab[tabId]?.rendererId)
                : undefined
              if (key !== null) {
                viewerControls.set(key, {
                  manualEditor: rendererId === EDITOR_ID,
                  selectEditor: () => props.actions?.selected?.(tabId, EDITOR_ID),
                  selectPreview: () => props.actions?.selected?.(tabId, undefined),
                })
              }
              useEffect(() => {
                if (key === null) return undefined
                return () => { viewerControls.delete(key) }
              }, [key])
              const element = Original(props)
              if (!React.isValidElement(element) || !element.props || rendererId === EDITOR_ID
                || element.props.tools === null || element.props.tools === undefined) return element
              const children = React.Children.toArray(element.props.tools)
              const editButton = h('button', {
                type: 'button',
                'data-local-suite-edit': '',
                title: t('editTitle'),
                'aria-label': t('edit'),
                style: {
                  padding: '2px 8px', font: 'inherit', fontSize: 11, cursor: 'pointer',
                  border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)',
                  background: 'transparent', color: 'var(--dsw-alias-label-primary)',
                },
                onClick: () => {
                  if (tabId !== undefined && tabId !== null) props.actions?.selected?.(tabId, EDITOR_ID)
                },
              }, t('edit'))
              return React.cloneElement(element, {
                tools: h(React.Fragment, null, ...children, editButton),
              })
            }
            LocalSuiteTextPreview.displayName = 'LocalSuiteTextPreview'
            entry.component = LocalSuiteTextPreview
            wrappedTextPreviews.set(entry, { original: Original, wrapper: LocalSuiteTextPreview })
            patchedTextPreviews.add(entry)
          }
          ctx.effect(() => {
            const unsubscribe = ctx.slots.subscribe('sidebar.right.pane.tab', patchTextPreview)
            patchTextPreview()
            return () => {
              try { unsubscribe?.() } catch {}
              for (const entry of patchedTextPreviews) {
                const record = wrappedTextPreviews.get(entry)
                if (record && entry.component === record.wrapper) entry.component = record.original
              }
              patchedTextPreviews.clear()
              viewerControls.clear()
            }
          }, 'file-editor: native preview toolbar')

          if (suite && typeof suite.registerSettingsSection === 'function') {
            const disposeSection = suite.registerSettingsSection({
              id: 'file-editor',
              order: 20,
              title: () => t('settingsNav'),
              render: (props) => h(EditorSettings, { ...props, t }),
            })
            ctx.effect(() => disposeSection, 'file-editor: settings section')
          }
        },
      }
    }
    features.push(['file-editor', make_file_editor])

    // ==================== 域 6：会话跨工作区移动 ====================
    // ---- feature: session-move ----
    function make_session_move(require, suite) {

    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    const NS = 'session-workspace-move'
    const MOVE_MIME = 'application/x-dsh-session-move'

    let overlayState = { hover: null, confirm: null, toast: null }
    const overlayListeners = new Set()
    function subscribeOverlay(listener) {
      overlayListeners.add(listener)
      return () => overlayListeners.delete(listener)
    }
    function getOverlay() { return overlayState }
    function publishOverlay(patch) {
      overlayState = { ...overlayState, ...patch }
      for (const listener of overlayListeners) listener()
    }

    let activeDrag = null

    function remoteCommands(ctx) {
      const attempts = [
        () => ctx.get('remote.commands'),
        () => ctx.get('remote')?.commands,
        () => ctx.remote?.commands,
      ]
      for (const attempt of attempts) {
        try {
          const candidate = attempt()
          if (candidate !== undefined && candidate !== null) return candidate
        } catch {}
      }
      throw new Error('命令通道不可用：remote.commands 尚未就绪')
    }

    function executeCommand(ctx, sessionId, line) {
      if (!sessionId) throw new Error('缺少执行会话')
      return remoteCommands(ctx).execute(sessionId, line, []).then((result) => {
        if (!result.ok) {
          const code = result.error?.code
          throw new Error(`${result.error?.message ?? '命令失败'}${code ? ` (${code})` : ''}`)
        }
        return parseCommandValue(result.value)
      })
    }

    async function refreshMovedSession(ctx, sessionId) {
      try {
        if (typeof ctx?.sessions?.refreshProjections === 'function') {
          await ctx.sessions.refreshProjections(sessionId)
        }
      } catch {
        // A projection refresh is best-effort; the durable move already succeeded.
      }
    }

    function workspaceTargetAt(clientX, clientY) {
      const element = document.elementFromPoint(clientX, clientY)
      const row = element?.closest?.('[data-row-key^="workspace:"]')
      if (!row) return null
      const key = row.getAttribute('data-row-key').slice('workspace:'.length)
      const rect = row.getBoundingClientRect()
      const label = row.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) || key
      return {
        key,
        ungrouped: key === '',
        title: label,
        rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      }
    }

    function endDrag() {
      if (activeDrag === null) return
      document.removeEventListener('dragover', activeDrag.onDragOver)
      document.removeEventListener('drop', activeDrag.onDrop)
      document.removeEventListener('dragend', activeDrag.onDragEnd)
      activeDrag = null
      publishOverlay({ hover: null })
    }

    async function loadWorkspaceTitle(drag) {
      try {
        const data = await executeCommand(drag.ctx, drag.executorId, '/session-move list')
        const workspace = (data?.workspaces ?? []).find((item) => String(item.id) === drag.targetKey)
        const current = getOverlay().confirm
        if (workspace !== undefined && current !== null && current.sessionId === drag.sessionId
          && current.targetKey === drag.targetKey) {
          publishOverlay({ confirm: { ...current, targetTitle: workspace.title } })
        }
      } catch {
        // The key remains a readable fallback title.
      }
    }

    function beginDrag(sessionId, ctx, t, executorId) {
      endDrag()
      const drag = { sessionId, ctx, t, executorId, targetKey: null, onDragOver: null, onDrop: null, onDragEnd: null }
      drag.onDragOver = (event) => {
        if (activeDrag !== drag) return
        const target = workspaceTargetAt(event.clientX, event.clientY)
        if (target === null) {
          publishOverlay({ hover: null })
          return
        }
        event.preventDefault()
        if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'move'
        publishOverlay({ hover: target })
      }
      drag.onDrop = (event) => {
        if (activeDrag !== drag) return
        // Always claim the drop: letting it fall through would let the browser
        // insert the dragged text/plain session id into whatever is focused.
        event.preventDefault()
        const target = workspaceTargetAt(event.clientX, event.clientY)
        if (target === null) {
          endDrag()
          return
        }
        if (target.ungrouped) {
          publishOverlay({ hover: null, toast: { kind: 'error', text: t('ungroupedRefused') } })
          endDrag()
          return
        }
        drag.targetKey = target.key
        publishOverlay({
          hover: null,
          confirm: {
            sessionId,
            executorId,
            targetKey: target.key,
            targetTitle: target.title,
            ctx,
            t,
            busy: false,
          },
        })
        void loadWorkspaceTitle(drag)
        endDrag()
      }
      drag.onDragEnd = () => { endDrag() }
      activeDrag = drag
      document.addEventListener('dragover', drag.onDragOver)
      document.addEventListener('drop', drag.onDrop)
      document.addEventListener('dragend', drag.onDragEnd)
      return drag
    }

    async function confirmMove() {
      const request = getOverlay().confirm
      if (request === null || request.busy) return
      publishOverlay({ confirm: { ...request, busy: true } })
      try {
        const payload = JSON.stringify({
          action: 'move',
          sessionId: request.sessionId,
          target: request.targetKey,
        })
        const result = await executeCommand(request.ctx, request.executorId, `/session-move ${payload}`)
        await refreshMovedSession(request.ctx, request.sessionId)
        publishOverlay({
          confirm: null,
          toast: {
            kind: 'ok',
            text: result.changed === false
              ? request.t('alreadyThere')
              : `${request.t('moved')} · ${request.targetTitle}`,
          },
        })
      } catch (error) {
        publishOverlay({
          confirm: null,
          toast: { kind: 'error', text: error instanceof Error ? error.message : String(error) },
        })
      }
    }

    function SessionDragSettings({ t }) {
      const current = useSyncExternalStore(subscribeDragSettings, getDragSettings, getDragSettings)
      return h('div', {
        'data-local-suite-session-drag-settings': '',
        style: { display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 720 },
      }, [
        h('label', {
          style: {
            display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer',
            fontSize: 12, color: 'var(--dsw-alias-label-primary)',
          },
        }, [
          h(SuiteSwitch, {
            key: 'input', checked: current.enabled !== false,
            onChange: (checked) => setDragSettings({ enabled: checked }),
          }),
          h('span', { key: 'label' }, t('dragSettingLabel')),
        ]),
        h('div', { key: 'hint', style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)' } }, t('dragSettingHint')),
      ])
    }

    function DragHandle(props) {
      const { sessionId, t, ctx } = props
      const dragSettings = useSyncExternalStore(subscribeDragSettings, getDragSettings, getDragSettings)
      const sessionState = typeof props.useSessions === 'function'
        ? props.useSessions((state) => state)
        : null
      const liveIds = sessionState?.ids ?? []
      const byId = sessionState?.byId ?? {}
      const executorId = liveIds.find((id) => (byId[id]?.retainedBy?.mainView ?? 0) > 0)
        ?? liveIds[0]
        ?? sessionId
      const row = byId[sessionId]
      // Resident sessions can move safely once the archive-manager overlay is
      // installed (it detaches and re-attaches the agent); only a running turn
      // must hide the handle.
      const isRunning = row?.running === true
      // Only release the drag this handle started: other rows unmounting while a
      // drag is in flight must not cancel it.
      const dragRef = useRef(null)
      useEffect(() => () => {
        if (dragRef.current !== null && activeDrag === dragRef.current) endDrag()
        dragRef.current = null
      }, [])
      if (dragSettings.enabled === false || isRunning) return null
      return h('button', {
        type: 'button',
        draggable: true,
        tabIndex: -1,
        title: t('dragHint'),
        'aria-label': t('dragHint'),
        style: {
          border: '1px solid var(--dsw-alias-border-l2)',
          borderRadius: 'var(--dsw-radius-xs)',
          background: 'transparent',
          color: 'var(--dsw-alias-label-secondary)',
          cursor: 'grab',
          font: 'inherit',
          lineHeight: 1,
          padding: '2px 5px',
        },
        onClick: (event) => event.stopPropagation(),
        onDragStart: (event) => {
          event.stopPropagation()
          const transfer = event.dataTransfer
          if (transfer !== null && transfer !== undefined) {
            transfer.effectAllowed = 'move'
            transfer.setData(MOVE_MIME, sessionId)
            transfer.setData('text/plain', sessionId)
          }
          dragRef.current = beginDrag(sessionId, ctx, t, executorId)
        },
        onDragEnd: (event) => {
          event.stopPropagation()
          endDrag()
        },
      }, '⠿')
    }

    function ConfirmOverlay(props) {
      const { t } = props
      const state = useSyncExternalStore(subscribeOverlay, getOverlay)
      useEffect(() => {
        if (state.toast === null) return undefined
        const timer = setTimeout(() => publishOverlay({ toast: null }), 4200)
        return () => clearTimeout(timer)
      }, [state.toast])
      const hover = state.hover
      const confirm = state.confirm
      const toast = state.toast
      const confirmOpen = confirm !== null
      const dialogRef = useRef(null)
      useEffect(() => {
        if (!confirmOpen) return undefined
        const previous = document.activeElement
        dialogRef.current?.focus()
        return () => { if (previous instanceof HTMLElement) previous.focus() }
      }, [confirmOpen])
      return h(React.Fragment, null, [
        hover ? h('div', {
          key: 'hover',
          'aria-hidden': 'true',
          style: {
            position: 'fixed',
            top: hover.rect.top,
            left: hover.rect.left,
            width: hover.rect.width,
            height: hover.rect.height,
            zIndex: 2147483000,
            boxSizing: 'border-box',
            border: '2px solid var(--dsw-alias-button-info-fill)',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'color-mix(in srgb, var(--dsw-alias-button-info-fill) 12%, transparent)',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            padding: '0 10px',
          },
        }, h('span', {
          style: {
            fontSize: 11,
            color: 'var(--dsw-alias-button-info-fill)',
            background: 'var(--dsw-alias-bg-overlay)',
            borderRadius: 'var(--dsw-radius-xs)',
            padding: '2px 6px',
          },
        }, t('dropTarget'))) : null,
        confirm ? h('div', {
          key: 'backdrop',
          style: {
            position: 'fixed', inset: 0, zIndex: 2147483001,
            background: 'var(--dsw-alias-bg-mask-1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          },
          onClick: () => { if (!confirm.busy) publishOverlay({ confirm: null }) },
        }, h('div', {
          ref: dialogRef,
          tabIndex: -1,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': t('confirmTitle'),
          onKeyDown: (event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              if (!confirm.busy) publishOverlay({ confirm: null })
              return
            }
            if (event.key !== 'Tab') return
            const focusables = [...(event.currentTarget.querySelectorAll('button:not([disabled])') ?? [])]
            if (focusables.length === 0) {
              event.preventDefault()
              event.currentTarget.focus()
              return
            }
            const first = focusables[0]
            const last = focusables[focusables.length - 1]
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault()
              last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault()
              first.focus()
            }
          },
          style: {
            width: 'min(420px, calc(100vw - 32px))',
            boxSizing: 'border-box',
            padding: 18,
            borderRadius: 'var(--dsw-radius-lg)',
            border: '1px solid var(--dsw-alias-border-l2)',
            background: 'var(--dsw-alias-bg-overlay)',
            color: 'var(--dsw-alias-label-primary)',
            boxShadow: 'var(--dsw-elevation-prominent)',
          },
          onClick: (event) => event.stopPropagation(),
        }, [
          h('div', { key: 'title', style: { fontSize: 15, fontWeight: 600, marginBottom: 10 } }, t('confirmTitle')),
          h('div', { key: 'body', style: { fontSize: 13, lineHeight: 1.6, overflowWrap: 'anywhere' } },
            t('confirmBody', { id: confirm.sessionId, target: confirm.targetTitle })),
          h('div', { key: 'actions', style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 } }, [
            h('button', {
              key: 'cancel', type: 'button',
              disabled: confirm.busy,
              style: buttonStyle(false),
              onClick: () => publishOverlay({ confirm: null }),
            }, t('cancel')),
            h('button', {
              key: 'ok', type: 'button',
              disabled: confirm.busy,
              style: buttonStyle(true),
              onClick: () => void confirmMove(),
            }, confirm.busy ? t('busy') : t('confirm')),
          ]),
        ])) : null,
        toast ? h('div', {
          key: 'toast',
          role: 'status',
          style: {
            ...messageStyle(toast.kind),
            position: 'fixed',
            left: '50%',
            bottom: 24,
            transform: 'translateX(-50%)',
            zIndex: 2147483002,
            maxWidth: 'min(520px, calc(100vw - 32px))',
            boxShadow: 'var(--dsw-elevation-soft)',
          },
        }, toast.text) : null,
      ])
    }

    function readCommandValue(value) {
      if (value === undefined || value === null) return ''
      if (typeof value === 'string') return value
      if (typeof value.text === 'string') return value.text
      return JSON.stringify(value)
    }

    /** Unwrap /session-move's JSON payload, including the command result envelope. */
    function parseCommandValue(value) {
      const text = readCommandValue(value)
      let outer
      try {
        outer = JSON.parse(text)
      } catch {
        outer = undefined
      }
      const payload = outer?.result ?? outer
      if (payload?.kind === 'error') throw new Error(payload.text || '命令失败')
      const bodyText = typeof payload?.text === 'string' ? payload.text : text
      try {
        return JSON.parse(bodyText)
      } catch {
        return bodyText
      }
    }

    function sectionStyle() {
      return { display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 720 }
    }

    function rowStyle() {
      return { display: 'flex', flexDirection: 'column', gap: 6 }
    }

    function labelStyle() {
      return { fontSize: 13, fontWeight: 600, opacity: 0.9 }
    }

    function inputStyle() {
      return {
        width: '100%',
        boxSizing: 'border-box',
        padding: '8px 10px',
        borderRadius: 'var(--dsw-radius-sm)',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
        caretColor: 'var(--dsw-alias-label-primary)',
        colorScheme: 'light dark',
        font: 'inherit',
      }
    }

    function SelectField({ value, onChange, options, ariaLabel }) {
      const [open, setOpen] = useState(false)
      const rootRef = useRef(null)
      const selected = options.find((item) => item.value === value)
      const optionButtons = () => [...(rootRef.current?.querySelectorAll('button[role="option"]') ?? [])]
      const closeAndFocus = () => {
        setOpen(false)
        rootRef.current?.querySelector('button[role="combobox"]')?.focus()
      }

      // Opening the listbox (click, Enter, Space or ArrowDown) moves focus to the
      // selected option so keyboard users land inside the menu.
      useEffect(() => {
        if (!open) return
        const buttons = optionButtons()
        const index = options.findIndex((item) => item.value === value)
        ;(buttons[index >= 0 ? index : 0] ?? buttons[0])?.focus()
      }, [open, options.length])

      useEffect(() => {
        if (!open) return undefined
        function onPointerDown(event) {
          if (!rootRef.current?.contains(event.target)) setOpen(false)
        }
        function onKeyDown(event) {
          if (event.key === 'Escape') {
            event.stopPropagation()
            setOpen(false)
            rootRef.current?.querySelector('button[role="combobox"]')?.focus()
          }
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open])

      const controlStyle = {
        ...inputStyle(),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        textAlign: 'left',
        cursor: 'pointer',
      }
      const popupStyle = {
        position: 'absolute',
        top: 'calc(100% + 4px)',
        left: 0,
        right: 0,
        zIndex: 30,
        boxSizing: 'border-box',
        maxHeight: 240,
        overflowY: 'auto',
        padding: 4,
        borderRadius: 'var(--dsw-radius-sm)',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: 'var(--dsw-alias-bg-overlay)',
        color: 'var(--dsw-alias-label-primary)',
        boxShadow: 'var(--dsw-elevation-prominent)',
      }
      const optionStyle = (active) => ({
        display: 'block',
        width: '100%',
        boxSizing: 'border-box',
        padding: '7px 9px',
        border: 0,
        borderRadius: 'var(--dsw-radius-xs)',
        background: active ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        textAlign: 'left',
        cursor: 'pointer',
        font: 'inherit',
        overflowWrap: 'anywhere',
      })

      return h('div', { ref: rootRef, style: { position: 'relative' } }, [
        h('button', {
          key: 'control',
          type: 'button',
          role: 'combobox',
          'aria-label': ariaLabel,
          'aria-haspopup': 'listbox',
          'aria-expanded': open,
          style: controlStyle,
          onClick: () => setOpen((current) => !current),
          onKeyDown: (event) => {
            if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setOpen(true)
            } else if (event.key === 'Escape' && open) {
              event.preventDefault()
              closeAndFocus()
            }
          },
        }, [
          h('span', {
            key: 'value',
            style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          }, selected?.label ?? ''),
          h('span', {
            key: 'caret',
            style: { flex: '0 0 auto', color: 'var(--dsw-alias-label-secondary)' },
          }, open ? '▴' : '▾'),
        ]),
        open
          ? h('div', {
            key: 'popup',
            role: 'listbox',
            style: popupStyle,
            onKeyDown: (event) => {
              const buttons = optionButtons()
              const current = buttons.indexOf(document.activeElement)
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                const step = event.key === 'ArrowDown' ? 1 : -1
                const next = buttons.length === 0 ? -1 : (current + step + buttons.length) % buttons.length
                if (next >= 0) buttons[next].focus()
              } else if (event.key === 'Home' || event.key === 'End') {
                event.preventDefault()
                const next = event.key === 'Home' ? 0 : buttons.length - 1
                if (next >= 0) buttons[next].focus()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                closeAndFocus()
              } else if (event.key === 'Tab') {
                // Hand focus back to the combobox first; the browser then moves
                // it on from there instead of dropping it on <body>.
                closeAndFocus()
              }
            },
          }, options.map((item) => (
              h('button', {
                key: item.value,
                type: 'button',
                role: 'option',
                tabIndex: -1,
                'aria-selected': item.value === value,
                style: optionStyle(item.value === value),
                onClick: () => {
                  onChange(item.value)
                  closeAndFocus()
                },
              }, item.label)
            )))
          : null,
      ])
    }

    function buttonStyle(primary) {
      return {
        padding: '8px 14px',
        borderRadius: 'var(--dsw-radius-sm)',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: primary ? 'var(--dsw-alias-button-primary-fill)' : 'transparent',
        color: primary ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-label-primary)',
        cursor: 'pointer',
        font: 'inherit',
      }
    }

    function messageStyle(kind) {
      return {
        fontSize: 12,
        lineHeight: 1.5,
        padding: '8px 10px',
        borderRadius: 'var(--dsw-radius-sm)',
        background: kind === 'error'
          ? 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent)'
          : 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
        borderLeft: kind === 'error'
          ? '3px solid var(--dsw-alias-state-error-primary)'
          : undefined,
        overflowWrap: 'anywhere',
      }
    }

    return {
      inject: ['slots', 'locale', 'remote.commands', 'uiSession', 'sessions'],
      apply(ctx) {
        const dictionaries = {
          zh: {
            nav: '跨工作区移动会话',
            busy: '处理中…',
            moved: '会话已移动',
            alreadyThere: '会话已经在该工作区',
            dragHint: '拖到工作区上移动会话',
            dragSettingLabel: '显示会话拖动手柄',
            dragSettingHint: '在左侧会话行显示 ⠿ 手柄（运行中的任务除外），直接拖到目标工作区或虚拟分组即可移动会话；不需要单独的移动会话设置标签。',
            dropTarget: '松开后确认移动',
            confirmTitle: '确认跨工作区移动',
            confirmBody: '把会话 {id} 移到「{target}」？会改写持久化表头、迁移日志目录并更新工作区归属。',
            cancel: '取消',
            confirm: '确认移动',
            ungroupedRefused: '不能移动到“未分组”；请选择真实工作区或虚拟分组。',
          },
          en: {
            nav: 'Move session across workspaces',
            busy: 'Working…',
            moved: 'Session moved',
            alreadyThere: 'The session is already in that workspace',
            dragHint: 'Drag onto a workspace to move this session',
            dragSettingLabel: 'Show session drag handles',
            dragSettingHint: 'Shows a ⠿ handle on sidebar sessions (except while running); drag it onto a workspace or virtual group to move the session. No separate move-settings tab.',
            dropTarget: 'Release to confirm the move',
            confirmTitle: 'Confirm cross-workspace move',
            confirmBody: 'Move session {id} to “{target}”? This rewrites the durable header, relocates the log directory, and updates workspace membership.',
            cancel: 'Cancel',
            confirm: 'Move session',
            ungroupedRefused: 'Cannot move to “Ungrouped”; choose a real workspace or virtual group.',
          },
        }
        ctx.effect(() => {
          const disposers = []
          try {
            disposers.push(ctx.locale.register(NS, dictionaries))
          } catch (error) {
            // Re-activation or a hot reload can hand us the same namespace twice;
            // that must not take the whole plugin down with it.
            if (!/already has locale/.test(String(error))) throw error
          }
          return () => {
            for (const dispose of disposers) dispose()
          }
        }, 'session-move: dictionaries')
        const t = ctx.locale.bind(NS)
        const register = (slot, options, render) => {
          try {
            ctx.slots.inject(slot, () => ctx.slots.register(options, render))
          } catch (error) {
            console.error(`[session-workspace-move] could not register ${slot}`, error)
          }
        }
        if (suite && typeof suite.registerSettingsSection === 'function') {
          const disposeSettingsSection = suite.registerSettingsSection({
            id: 'session-drag',
            tab: 'general',
            order: 10,
            title: () => t('nav'),
            render: () => h(SessionDragSettings, { t }),
          })
          ctx.effect(() => disposeSettingsSection, 'session-move: general settings section')
        }
        register('sidebar.workspaces.session.row.action', {
          name: 'sidebar.workspaces.session.row.action',
          id: 'session-workspace-move.drag',
          order: 300,
          locale: NS,
        }, (props) => h(DragHandle, { ...props, t, ctx }))
        register('shell.overlay', {
          name: 'shell.overlay',
          id: 'session-workspace-move.confirm',
          order: 300,
          locale: NS,
        }, () => h(ConfirmOverlay, { t, ctx }))
      },
    }
    }
    features.push(['session-move', make_session_move])

    // ==================== 域 7：外观（彩虹输入框） ====================
    // ---- feature: rainbow (minified) ----
    function make_rainbow(require, suite) {
      const e = require
var t={exports:{}},n=t.exports;Object.defineProperty(n,Symbol.toStringTag,{value:`Module`});let r=e("react"),a=e("react/jsx-runtime"),i={Switch:SafeSwitch};function o(e){return e.promptError||e.lastAgentError?`error`:e.running?`running`:`idle`}function s(e,t){return t===`error`?`error`:e?`attention`:t}function c(e){let t=e.useSession(o),n=e.useSessionStatus(t=>t.get(e.sessionId)?.pendingInteraction!==void 0),i=(0,r.useRef)(null),a=(0,r.useRef)(null);return(0,r.useEffect)(()=>{let e=s(n,t);e===`idle`?delete document.documentElement.dataset.crbState:document.documentElement.dataset.crbState=e},[t,n]),(0,r.useEffect)(()=>{let e=i.current;i.current=t===`running`,e===!0&&t===`idle`&&(document.documentElement.dataset.crbCelebrate=`1`,a.current!==null&&window.clearTimeout(a.current),a.current=window.setTimeout(()=>{delete document.documentElement.dataset.crbCelebrate,a.current=null},900))},[t]),(0,r.useEffect)(()=>()=>{a.current!==null&&window.clearTimeout(a.current),delete document.documentElement.dataset.crbState,delete document.documentElement.dataset.crbCelebrate},[]),null}let l=`dsh-ui-composer-rainbow/settings.module.css`;if(typeof document<`u`&&document.querySelector(`style[data-plugin-css=`+JSON.stringify(l)+`]`)===null){let e=document.createElement(`style`);e.dataset.plugin=`dsh-ui-composer-rainbow`,e.dataset.pluginCss=l,e.textContent=`._3Wpiiq_section{gap:var(--dsw-specific-spacing-4,16px);flex-direction:column;display:flex}._3Wpiiq_groupCard{gap:var(--dsw-specific-spacing-4,16px);padding:var(--dsw-specific-spacing-4,16px);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;flex-direction:column;display:flex}._3Wpiiq_row{justify-content:space-between;align-items:center;gap:var(--dsw-specific-spacing-4,16px);display:flex}._3Wpiiq_rowText{gap:var(--dsw-specific-spacing-1,4px);flex-direction:column;min-width:0;display:flex}._3Wpiiq_label{font-size:var(--dsw-typography-font-size-body,14px);color:var(--dsw-alias-label-primary)}._3Wpiiq_desc{font-size:var(--dsw-typography-font-size-caption,12px);color:var(--dsw-alias-label-secondary)}._3Wpiiq_rangeRow{align-items:center;gap:var(--dsw-specific-spacing-3,12px);flex:1;max-width:260px;display:flex}._3Wpiiq_range{accent-color:var(--dsw-alias-button-info-fill);flex:1;min-width:0}._3Wpiiq_value{font-size:var(--dsw-typography-font-size-caption,12px);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}._3Wpiiq_chipRow{gap:var(--dsw-specific-spacing-2,8px);flex-wrap:wrap;justify-content:flex-end;display:flex}._3Wpiiq_stackRow{gap:var(--dsw-specific-spacing-2,8px);flex-direction:column;display:flex}._3Wpiiq_chipGrid{gap:var(--dsw-specific-spacing-2,8px);grid-template-columns:repeat(3,minmax(0,1fr));display:grid}._3Wpiiq_chip{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2,transparent);color:var(--dsw-alias-label-secondary);font-size:var(--dsw-typography-font-size-caption,12px);cursor:pointer;border-radius:10px;align-items:center;gap:8px;padding:8px 10px;transition:border-color .2s,background .2s;display:inline-flex}._3Wpiiq_chip:hover{border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary)}._3Wpiiq_chipLabel{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}._3Wpiiq_swatch{border:1px solid var(--dsw-alias-border-l1);border-radius:50%;flex:none;width:16px;height:16px}._3Wpiiq_chipActive{border-color:var(--dsw-alias-button-info-fill);background:color-mix(in srgb, var(--dsw-alias-button-info-fill) 12%, transparent);color:var(--dsw-alias-label-primary-bluish);cursor:default}._3Wpiiq_resetRow{justify-content:flex-end;display:flex}._3Wpiiq_groupTitle{letter-spacing:.02em;color:var(--dsw-alias-label-secondary);margin:-2px 0 -6px;font-size:13px;font-weight:600;display:block}`,document.head.appendChild(e)}var u={chip:`_3Wpiiq_chip`,chipActive:`_3Wpiiq_chipActive`,chipGrid:`_3Wpiiq_chipGrid`,chipLabel:`_3Wpiiq_chipLabel`,chipRow:`_3Wpiiq_chipRow`,desc:`_3Wpiiq_desc`,groupCard:`_3Wpiiq_groupCard`,groupTitle:`_3Wpiiq_groupTitle`,label:`_3Wpiiq_label`,range:`_3Wpiiq_range`,rangeRow:`_3Wpiiq_rangeRow`,resetRow:`_3Wpiiq_resetRow`,row:`_3Wpiiq_row`,rowText:`_3Wpiiq_rowText`,section:`_3Wpiiq_section`,stackRow:`_3Wpiiq_stackRow`,swatch:`_3Wpiiq_swatch`,value:`_3Wpiiq_value`};let d=Object.freeze({enabled:!0,periodSec:4,widthPx:2,palette:`rainbow`,reverse:!1,side:`all`,breathe:!1,glow:!1,flow:2}),f=[`rainbow`,`aurora`,`sunset`,`peach`,`ocean`,`cyberpunk`,`theme`],p=[`all`,`top`,`bottom`],m=`dsh-ui-composer-rainbow.prefs`;function h(e){return typeof e==`number`&&Number.isFinite(e)?Math.min(2,Math.max(0,Math.round(e))):e===`off`?0:e===`subtle`||e===`single`?1:e===`vivid`||e===`dual`?2:d.flow}function g(e){let t=e??{},n=typeof t.periodSec==`number`&&Number.isFinite(t.periodSec)?Math.min(10,Math.max(1,Math.round(t.periodSec))):d.periodSec,r=typeof t.widthPx==`number`&&Number.isFinite(t.widthPx)?Math.min(6,Math.max(1,Math.round(t.widthPx))):d.widthPx;return{enabled:typeof t.enabled==`boolean`?t.enabled:d.enabled,periodSec:n,widthPx:r,palette:f.includes(t.palette)?t.palette:d.palette,reverse:typeof t.reverse==`boolean`?t.reverse:d.reverse,side:p.includes(t.side)?t.side:d.side,breathe:typeof t.breathe==`boolean`?t.breathe:d.breathe,glow:typeof t.glow==`boolean`?t.glow:d.glow,flow:h(t.flow)}}function _(){let e;try{e=JSON.parse(localStorage.getItem(m)??``)}catch{return{...d}}return g(e)}function v(e){try{localStorage.setItem(m,JSON.stringify(e))}catch{}y(e)}function y(e){let t=document.documentElement;e.enabled?delete t.dataset.crbOff:t.dataset.crbOff=`1`,t.dataset.crbPalette=e.palette,t.dataset.crbSide=e.side,e.breathe?t.dataset.crbBreathe=`1`:delete t.dataset.crbBreathe,e.glow?t.dataset.crbGlow=`1`:delete t.dataset.crbGlow,t.style.setProperty(`--dsh-crb-period`,`${e.periodSec}s`),t.style.setProperty(`--dsh-crb-width`,`${e.widthPx}px`),t.style.setProperty(`--dsh-crb-direction`,e.reverse?`reverse`:`normal`),t.dataset.crbFlow=String(e.flow)}let b={rainbow:`#38bdf8, #818cf8, #c084fc, #f472b6, #fb7185, #fb923c, #fbbf24, #a3e635, #34d399, #22d3ee, #38bdf8`,aurora:`#22d3ee, #34d399, #4ade80, #a7f3d0, #2dd4bf, #38bdf8, #818cf8, #22d3ee`,sunset:`#fbbf24, #fb923c, #f87171, #e879f9, #a855f7, #6366f1, #f97316, #fbbf24`,peach:`#fecaca, #fda4af, #f472b6, #fbcfe8, #fcd34d, #fdba74, #f9a8d4, #fecaca`,ocean:`#0ea5e9, #38bdf8, #818cf8, #6366f1, #22d3ee, #0ea5e9`,cyberpunk:`#00f0ff, #7b2ff7 28%, #ff2a6d 48%, #c800a8 62%, #00f0ff 78%, #d8feff 86%, #00f0ff 100%`,theme:`var(--dsw-alias-button-info-fill), color-mix(in srgb, var(--dsw-alias-button-info-fill) 65%, white), color-mix(in srgb, var(--dsw-alias-button-info-fill) 72%, #0ea5e9), color-mix(in srgb, var(--dsw-alias-button-info-fill) 70%, black), var(--dsw-alias-button-info-fill)`},x=[{value:`rainbow`,key:`paletteRainbow`},{value:`aurora`,key:`paletteAurora`},{value:`sunset`,key:`paletteSunset`},{value:`peach`,key:`palettePeach`},{value:`ocean`,key:`paletteOcean`},{value:`cyberpunk`,key:`paletteCyberpunk`},{value:`theme`,key:`paletteTheme`}],S=[{value:`all`,key:`sideAll`},{value:`top`,key:`sideTop`},{value:`bottom`,key:`sideBottom`}],C=[{value:0,key:`flowOff`},{value:1,key:`flowSingle`},{value:2,key:`flowDual`}];function w(e,t,n){let r={...e,...t};n(r),v(r)}function SafeSwitch({checked:e,label:t,onChange:n}){return(0,a.jsx)(`button`,{type:`button`,role:`switch`,'aria-checked':!!e,'aria-label':t,onClick:()=>n(!e),style:{minWidth:36,height:20,padding:2,border:0,borderRadius:999,cursor:`pointer`,background:e?`var(--dsw-alias-button-info-fill)`:`var(--dsw-alias-state-idle-primary)`,boxShadow:`inset 0 0 0 1px var(--dsw-alias-border-l2)`,font:`inherit`,fontSize:11,lineHeight:`16px`,display:`inline-flex`,alignItems:`center`},children:(0,a.jsx)(`span`,{style:{display:`block`,width:16,height:16,borderRadius:`50%`,background:`var(--dsw-alias-switch-thumb)`,transform:e?`translateX(16px)`:`translateX(0)`,transition:`transform .16s ease`}})})}function T({t:e}){let[t,n]=(0,r.useState)(_),o=n;return/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.section,children:/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.groupCard,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.groupTitle,children:e(`nav`)}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rowText,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`enable`)}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.desc,children:e(`enableDesc`)})]}),/* @__PURE__ */ (0,a.jsx)(i.Switch,{checked:t.enabled,label:e(`enable`),onChange:e=>{w(t,{enabled:e},o)}})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rowText,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`period`)}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.desc,children:e(`stateNote`)})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rangeRow,children:[/* @__PURE__ */ (0,a.jsx)(`input`,{className:u.range,type:`range`,min:1,max:10,step:1,value:t.periodSec,"aria-label":e(`period`),onChange:e=>{w(t,{periodSec:Number(e.currentTarget.value)},o)}}),/* @__PURE__ */ (0,a.jsxs)(`span`,{className:u.value,children:[t.periodSec,` `,e(`unitPerLoop`)]})]})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.rowText,children:/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`width`)})}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rangeRow,children:[/* @__PURE__ */ (0,a.jsx)(`input`,{className:u.range,type:`range`,min:1,max:6,step:1,value:t.widthPx,"aria-label":e(`width`),onChange:e=>{w(t,{widthPx:Number(e.currentTarget.value)},o)}}),/* @__PURE__ */ (0,a.jsxs)(`span`,{className:u.value,children:[t.widthPx,` `,e(`unitPx`)]})]})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rowText,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`glow`)}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.desc,children:e(`glowDesc`)})]}),/* @__PURE__ */ (0,a.jsx)(i.Switch,{checked:t.glow,label:e(`glow`),onChange:e=>{w(t,{glow:e},o)}})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.stackRow,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`palette`)}),/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.chipGrid,children:x.map(n=>/* @__PURE__ */ (0,a.jsxs)(`button`,{type:`button`,'aria-pressed':t.palette===n.value,className:t.palette===n.value?`${u.chip} ${u.chipActive}`:u.chip,onClick:()=>{w(t,{palette:n.value},o)},children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.swatch,style:{background:`conic-gradient(from 0deg, ${b[n.value]})`},"aria-hidden":`true`}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.chipLabel,children:e(n.key)})]},n.value))})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.rowText,children:/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`side`)})}),/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.chipRow,children:S.map(n=>/* @__PURE__ */ (0,a.jsx)(`button`,{type:`button`,'aria-pressed':t.side===n.value,className:t.side===n.value?`${u.chip} ${u.chipActive}`:u.chip,onClick:()=>{w(t,{side:n.value},o)},children:e(n.key)},n.value))})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.rowText,children:/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`reverse`)})}),/* @__PURE__ */ (0,a.jsx)(i.Switch,{checked:t.reverse,label:e(`reverse`),onChange:e=>{w(t,{reverse:e},o)}})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.rowText,children:/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`breathe`)})}),/* @__PURE__ */ (0,a.jsx)(i.Switch,{checked:t.breathe,label:e(`breathe`),onChange:e=>{w(t,{breathe:e},o)}})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.stackRow,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`flow`)}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.desc,children:e(`flowDesc`)}),/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.chipRow,children:C.map(n=>/* @__PURE__ */ (0,a.jsx)(`button`,{type:`button`,'aria-pressed':t.flow===n.value,className:t.flow===n.value?`${u.chip} ${u.chipActive}`:u.chip,onClick:()=>{w(t,{flow:n.value},o)},children:e(n.key)},n.value))})]}),/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.resetRow,children:/* @__PURE__ */ (0,a.jsx)(`button`,{type:`button`,className:u.chip,onClick:()=>{let e={...d};n(e),v(e)},children:e(`reset`)})})]})})}let E=`ui-composer-rainbow`,D={nav:`彩虹边框`,enable:`启用效果`,enableDesc:`沿聊天输入框边界流动的彩虹描边`,period:`流动速度`,width:`环带宽度`,unitPerLoop:`秒/圈`,unitPx:`px`,palette:`配色方案`,paletteRainbow:`经典彩虹`,paletteAurora:`极光青绿`,paletteSunset:`日落橙紫`,palettePeach:`蜜桃粉金`,paletteOcean:`海洋蓝紫`,paletteCyberpunk:`赛博霓虹`,paletteTheme:`跟随主题`,side:`显示位置`,sideAll:`四边`,sideTop:`仅顶边`,sideBottom:`仅底边`,reverse:`反向流动`,breathe:`呼吸明暗`,glow:`柔光外溢`,glowDesc:`细线外再漾开一圈静态软光晕，暗色主题下过渡更柔和`,stateNote:`会话运行时自动加速，等待审批时琥珀提醒，出错时红色警示`,flow:`流动光点`,flowDesc:`沿边框跑动的高光，让流动更容易看出来`,flowOff:`关闭`,flowSingle:`单光点`,flowDual:`双光点`,reset:`恢复默认`},O={nav:`Rainbow border`,enable:`Enable effect`,enableDesc:`A rainbow ring flowing along the composer border`,period:`Flow speed`,width:`Ring width`,unitPerLoop:`s/loop`,unitPx:`px`,palette:`Color scheme`,paletteRainbow:`Rainbow`,paletteAurora:`Aurora`,paletteSunset:`Sunset`,palettePeach:`Peach`,paletteOcean:`Ocean`,paletteCyberpunk:`Cyberpunk`,paletteTheme:`Follow theme`,side:`Placement`,sideAll:`All sides`,sideTop:`Top only`,sideBottom:`Bottom only`,reverse:`Reverse flow`,breathe:`Breathing`,glow:`Soft glow`,glowDesc:`A static halo spilling past the ring — softer transitions in dark themes`,stateNote:`Speeds up while running, amber while awaiting approval, red on errors`,flow:`Flow highlight`,flowDesc:`A moving specular bead that makes the flow visible`,flowOff:`Off`,flowSingle:`Single bead`,flowDual:`Two beads`,reset:`Reset to defaults`},k=`crb-ring`,A=`crb-glow`,j=`crb-has-ring`,M=`crb-bead`,N=`dsh-ui-composer-rainbow`;function P(){let e=/* @__PURE__ */ new WeakSet,t=t=>{if(e.has(t)||(e.add(t),t.querySelector(`:scope > .${k}`)!==null))return;let n=document.createElement(`div`);n.className=A,n.dataset.plugin=N;let r=document.createElement(`div`);r.className=`crb-glow-band`,n.appendChild(r);let i=document.createElement(`div`);i.className=k,i.dataset.plugin=N;let a=document.createElement(`div`);a.className=`crb-conic`,i.appendChild(a);let o=document.createElement(`div`);o.className=`${M} crb-bead--a`,o.dataset.plugin=N;let s=document.createElement(`div`);s.className=`${M} crb-bead--b`,s.dataset.plugin=N,i.appendChild(o),i.appendChild(s),t.appendChild(n),t.appendChild(i),t.classList.add(j)},n=()=>{for(let e of document.querySelectorAll(`[data-composer-card]`))t(e)},r=0,i=new MutationObserver(()=>{r===0&&(r=requestAnimationFrame(()=>{r=0,n()}))});return i.observe(document.documentElement,{childList:!0,subtree:!0}),n(),()=>{i.disconnect(),r!==0&&(cancelAnimationFrame(r),r=0);for(let e of document.querySelectorAll(`.${k}, .${A}`))e.remove();for(let e of document.querySelectorAll(`.${j}`))e.classList.remove(j)}}function F(){let e=Object.entries(b).map(([e,t])=>`
/* 配色方案：${e}。 */
html[data-crb-palette="${e}"] [data-composer-card]::before {
  background: conic-gradient(from 0deg, ${t});
}

html[data-crb-palette="${e}"] [data-composer-card] .crb-conic,
html[data-crb-palette="${e}"] [data-composer-card] .crb-glow-band {
  background: conic-gradient(from 0deg, ${t});
}`).join(`
`);return`
/* 默认变量：偏好服务在 <html> 上以内联样式覆盖。 */
:root {
  --dsh-crb-width: 2px;
  --dsh-crb-period: 4s;
  --dsh-crb-direction: normal;
  --dsh-crb-glow-extent: 14px;
  --dsh-crb-glow-blur: 5px;
  --dsh-crb-glow-opacity: 0.6;
  /* 流光珠周期：主珠快、次珠慢，方向相反。 */
  --dsh-crb-bead-a-period: 1.6s;
  --dsh-crb-bead-b-period: 2.6s;
}

/* 宿主输入框卡片（ui-conversation InputBar 的稳定 data 锚点）。 */
[data-composer-card] {
  position: relative;
}

/* 静态兜底：旋转图层还没挂上时，至少有一圈彩虹描边（不流动）。 */
[data-composer-card]::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: var(--dsh-crb-width);
  background: conic-gradient(from 0deg, ${b.rainbow});
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  pointer-events: none;
  transition: filter 0.3s ease;
}

/* 卡片上已有旋转图层：静态兜底退场，避免两层色带叠加。 */
[data-composer-card].crb-has-ring::before {
  display: none;
}

/* ——— 旋转图层 ——— 载体层只管遮罩，色彩层正方形锥形渐变绕中心自转。 */
[data-composer-card] .crb-ring {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: var(--dsh-crb-width);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  overflow: hidden;
  pointer-events: none;
}

[data-composer-card] .crb-conic {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 200%;
  aspect-ratio: 1 / 1;
  translate: -50% -50%;
  background: conic-gradient(from 0deg, ${b.rainbow});
  animation: dsh-crb-spin var(--dsh-crb-period) linear infinite;
  animation-direction: var(--dsh-crb-direction);
  will-change: transform;
}

@keyframes dsh-crb-spin {
  to { transform: rotate(360deg); }
}

/* ——— 流光珠 ——— 父层 .crb-ring 已用 mask 挖成边带，这里的 200% 正方形
   锥形渐变只负责提供"透明→白核→透明"的高光，随父层遮罩落到 2px 细线上。
   只动 transform（合成器搬运），渐变只光栅化一次，不逐帧重绘。 */
[data-composer-card] .crb-bead {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 200%;
  aspect-ratio: 1 / 1;
  translate: -50% -50%;
  background: conic-gradient(from 0deg, 
    rgba(255,255,255,1) 0deg,
    rgba(255,255,255,0.55) 1.2deg,
    rgba(255,255,255,0.14) 7deg,
    rgba(255,255,255,0) 18deg,
    rgba(255,255,255,0) 334deg,
    rgba(255,255,255,0.05) 344deg,
    rgba(255,255,255,0.14) 352deg,
    rgba(255,255,255,0.45) 357deg,
    rgba(255,255,255,0.85) 359.2deg,
    rgba(255,255,255,1) 360deg);
  will-change: transform;
  backface-visibility: hidden;
  pointer-events: none;
}

[data-composer-card] .crb-bead--a {
  animation: dsh-crb-spin var(--dsh-crb-bead-a-period) linear infinite;
  animation-direction: var(--dsh-crb-direction);
  animation-delay: -0.4s;
}

[data-composer-card] .crb-bead--b {
  animation: dsh-crb-spin var(--dsh-crb-bead-b-period) linear infinite reverse;
  animation-delay: -1.3s;
  opacity: 0.72;
}

/* 流光强度门控：0 全关，1 只留主珠，2 双珠（缺省）。 */
html[data-crb-flow="0"] [data-composer-card] .crb-bead { display: none; }
html[data-crb-flow="1"] [data-composer-card] .crb-bead--b { display: none; }
[data-composer-card]:focus-within .crb-bead { opacity: 1; }

/* ——— 柔光层（静态光晕，默认隐藏，<html data-crb-glow> 点亮）——— */
[data-composer-card] .crb-glow {
  display: none;
}

html[data-crb-glow] [data-composer-card] .crb-glow {
  display: block;
  position: absolute;
  inset: calc(-1 * var(--dsh-crb-glow-extent));
  padding: var(--dsh-crb-glow-extent);
  border-radius: inherit;
  filter: blur(var(--dsh-crb-glow-blur));
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  pointer-events: none;
}

[data-composer-card] .crb-glow-band {
  position: absolute;
  inset: var(--dsh-crb-glow-extent);
  border-radius: inherit;
  padding: calc(var(--dsh-crb-width) + 2px);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  opacity: var(--dsh-crb-glow-opacity);
  background: conic-gradient(from 0deg, ${b.rainbow});
  pointer-events: none;
}

${e}

/* 显示位置：仅顶边。 */
html[data-crb-side="top"] [data-composer-card]::before,
html[data-crb-side="top"] [data-composer-card] .crb-ring {
  -webkit-mask: linear-gradient(180deg, #fff 0 var(--dsh-crb-width), transparent var(--dsh-crb-width));
  mask: linear-gradient(180deg, #fff 0 var(--dsh-crb-width), transparent var(--dsh-crb-width));
}

html[data-crb-side="top"] [data-composer-card] .crb-glow-band {
  -webkit-mask: linear-gradient(180deg, #fff 0 calc(var(--dsh-crb-width) + 2px), transparent calc(var(--dsh-crb-width) + 2px));
  mask: linear-gradient(180deg, #fff 0 calc(var(--dsh-crb-width) + 2px), transparent calc(var(--dsh-crb-width) + 2px));
}

/* 显示位置：仅底边。 */
html[data-crb-side="bottom"] [data-composer-card]::before,
html[data-crb-side="bottom"] [data-composer-card] .crb-ring {
  -webkit-mask: linear-gradient(180deg, transparent calc(100% - var(--dsh-crb-width)), #fff calc(100% - var(--dsh-crb-width)));
  mask: linear-gradient(180deg, transparent calc(100% - var(--dsh-crb-width)), #fff calc(100% - var(--dsh-crb-width)));
}

html[data-crb-side="bottom"] [data-composer-card] .crb-glow-band {
  -webkit-mask: linear-gradient(180deg, transparent calc(100% - var(--dsh-crb-width) - 2px), #fff calc(100% - var(--dsh-crb-width) - 2px));
  mask: linear-gradient(180deg, transparent calc(100% - var(--dsh-crb-width) - 2px), #fff calc(100% - var(--dsh-crb-width) - 2px));
}

/* 呼吸明暗。 */
@keyframes dsh-crb-breathe {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
}

html[data-crb-breathe] [data-composer-card]::before,
html[data-crb-breathe] [data-composer-card] .crb-ring,
html[data-crb-breathe] [data-composer-card] .crb-glow {
  animation: dsh-crb-breathe calc(var(--dsh-crb-period) * 2) ease-in-out infinite;
}

/* 会话运行中：流动加速。 */
html[data-crb-state="running"] [data-composer-card] {
  --dsh-crb-period: 1.2s;
  --dsh-crb-bead-a-period: 0.9s;
  --dsh-crb-bead-b-period: 1.4s;
}

html[data-crb-state="error"] [data-composer-card] {
  --dsh-crb-bead-a-period: 0.7s;
  --dsh-crb-bead-b-period: 1.1s;
}
html[data-crb-state="attention"] [data-composer-card] {
  --dsh-crb-bead-a-period: 2.8s;
  --dsh-crb-bead-b-period: 3.6s;
}
html[data-crb-state="attention"] [data-composer-card]::before,
html[data-crb-state="attention"] [data-composer-card] .crb-conic,
html[data-crb-state="attention"] [data-composer-card] .crb-glow-band {
  background: conic-gradient(from 0deg, #f59e0b, #fbbf24, #fcd34d, #f59e0b, #d97706, #f59e0b);
}

html[data-crb-state="attention"] [data-composer-card] .crb-conic {
  animation-duration: 3s;
}

/* 会话出错：红色警示配色 + 快速脉冲。 */
html[data-crb-state="error"] [data-composer-card]::before,
html[data-crb-state="error"] [data-composer-card] .crb-conic,
html[data-crb-state="error"] [data-composer-card] .crb-glow-band {
  background: conic-gradient(from 0deg, #ef4444, #f87171, #fca5a5, #ef4444, #dc2626, #ef4444);
}

html[data-crb-state="error"] [data-composer-card] .crb-conic {
  animation-duration: 1s;
}

@keyframes dsh-crb-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}

html[data-crb-state="attention"] [data-composer-card] .crb-ring,
html[data-crb-state="attention"] [data-composer-card] .crb-glow {
  animation: dsh-crb-pulse 2s ease-in-out infinite;
}

html[data-crb-state="error"] [data-composer-card] .crb-ring,
html[data-crb-state="error"] [data-composer-card] .crb-glow {
  animation: dsh-crb-pulse 1.2s ease-in-out infinite;
}

/* 回合完成庆祝：快转一圈并提亮回落。 */
@keyframes dsh-crb-celebrate {
  0% { opacity: 1; }
  40% { opacity: 1; }
  60% { opacity: 0.4; }
  100% { opacity: 1; }
}

html[data-crb-celebrate] [data-composer-card]::before,
html[data-crb-celebrate] [data-composer-card] .crb-ring,
html[data-crb-celebrate] [data-composer-card] .crb-glow {
  animation: dsh-crb-celebrate 0.9s ease-out 1;
}

html[data-crb-celebrate] [data-composer-card] .crb-conic {
  animation: dsh-crb-spin 0.9s linear 1;
}

/* 输入框聚焦时环更亮更饱和。 */
[data-composer-card]:focus-within::before,
[data-composer-card]:focus-within .crb-ring,
[data-composer-card]:focus-within .crb-glow-band {
  filter: brightness(1.25) saturate(1.15);
}

/* 总开关关闭：隐藏伪元素、旋转图层与柔光层。 */
html[data-crb-off] [data-composer-card]::before,
html[data-crb-off] [data-composer-card] .crb-ring,
html[data-crb-off] [data-composer-card] .crb-glow,
html[data-crb-off] [data-composer-card] .crb-bead {
  display: none;
}

/* 用户显式选用本插件就是为了"流动"，因此"减少动态效果"不再关掉核心流动，
   否则只剩一圈左右固定的死色。此模式下仅放慢光点、去掉呼吸/脉冲等附加动效。 */
@media (prefers-reduced-motion: reduce) {
  [data-composer-card] {
    --dsh-crb-period: 7s;
    --dsh-crb-bead-a-period: 3.4s;
    --dsh-crb-bead-b-period: 5s;
  }

  [data-composer-card] .crb-bead--b {
    opacity: 0.4;
  }

  /* 只停附加动效；.crb-conic 与 .crb-bead 保持流动。 */
  [data-composer-card] .crb-ring,
  [data-composer-card] .crb-glow {
    animation: none !important;
  }
}
`}let I=[`slots`,`locale`];function L(e){try{R(e)}catch(e){throw console.error(`[dsh-ui-composer-rainbow] client apply failed`,e),e}}function R(e){console.info(`[dsh-ui-composer-rainbow] client build 1.1.0 (flowing beads)`),e.effect(()=>{let e=P();return()=>{e()}},`ui-composer-rainbow: ring layer`),e.effect(()=>{let e=document.createElement(`style`);return e.dataset.plugin=`dsh-ui-composer-rainbow`,e.textContent=F(),document.head.appendChild(e),()=>{e.remove()}},`ui-composer-rainbow: stylesheet`),e.effect(()=>(y(_()),()=>{let e=document.documentElement;delete e.dataset.crbOff,delete e.dataset.crbPalette,delete e.dataset.crbSide,delete e.dataset.crbBreathe,delete e.dataset.crbGlow,delete e.dataset.crbFlow,e.style.removeProperty(`--dsh-crb-period`),e.style.removeProperty(`--dsh-crb-width`),e.style.removeProperty(`--dsh-crb-direction`)}),`ui-composer-rainbow: initial preferences`),e.effect(()=>e.locale.register(E,{zh:D,en:O}),`ui-composer-rainbow: dictionaries`);let t=e.locale.bind(E);if(suite&&typeof suite.registerSettingsTab===`function`){let d=suite.registerSettingsTab({id:`composer-rainbow`,order:40,label:()=>t(`nav`),render:o=>T({...o,t})});e.effect(()=>d,`ui-composer-rainbow: settings tab`)}e.slots.inject(`conversation.composer.dock`,()=>e.slots.register({name:`conversation.composer.dock`,id:`composer-rainbow-state`,order:90},c))}return n.apply=L,n.inject=I,n.rainbowCss=F,t.exports
    }
    features.push(['rainbow', make_rainbow])

    // ==================== 域 8：技能与技能市场 ====================
    // ---- feature: skills-manager ----
    // A Plugins-page tab that lists every DSH skill and offers the management
    // operations people expect from skill managers: search, filters, favorites,
    // tags, details, enable/disable, duplicate, create, edit and delete. The
    // settings tab next door configures THIS feature, not individual skills.
    function make_skills(require, suite) {

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useSyncExternalStore, useRef } = React

    const NS = 'local-suite-skills'
    const SETTINGS_KEY = 'dsh-local-suite:skills:v1'
    const SKILL_DEFAULTS = Object.freeze({
      tabEnabled: true,
      pageSize: 50,
      defaultFilter: 'all',
      defaultScope: 'all',
      defaultSort: 'name',
      showPath: true,
      showSource: true,
      confirmDanger: true,
      autoRefresh: false,
      refreshSeconds: 30,
      includeNoPath: true,
      meta: {},
    })

    const dictionaries = {
      zh: {
        tab: '技能',
        title: '本地技能管理',
        desc: '列出所有已发现的 DSH 技能；可搜索、筛选、收藏、启停、预览、编辑、新建或删除。',
        refresh: '刷新',
        create: '新建技能',
        addSkill: '添加技能',
        createHint: '在可写技能根目录新建 SKILL.md',
        fromMarketHint: '48 条精选、GitHub 仓库、JSON 目录与 SkillsMP',
        manageReposHint: '添加仓库地址与 SkillsMP API Key',
        marketTitle: '技能市场',
        marketDesc: '从 GitHub 仓库、第三方目录或 SkillsMP 发现并安装技能，安装前可预览正文。',
        backToSkills: '返回已安装',
        fromMarket: '从仓库 / 市场安装',
        manageRepos: '管理技能仓库',
        marketSearch: '搜索技能名称、描述或来源',
        sourceCurated: '精选',
        sourceZh: '中文榜 TOP100',
        sourceGithub: 'GitHub 仓库',
        sourceCatalog: 'JSON 目录',
        sourceSkillsmp: 'SkillsMP',
        sourceAll: '全部',
        sourceZhAll: '中文技能',
        sourceMine: '我的来源',
        categoryAll: '全部类别',
        noDescription: '暂无描述',
        install: '安装',
        installed: '已安装',
        preview: '预览',
        previewTitle: '预览技能',
        installAsk: '安装技能「{name}」到 ~/.dsh/skills？来源：{source}',
        installSuccess: '已安装：{name}',
        repoAdd: '添加',
        repoRemove: '移除',
        repoPlaceholder: 'owner/repo 或 https://.../catalog.json',
        repoManageDesc: '添加 GitHub 仓库（owner/repo）或返回技能列表的 JSON 目录地址；可选填写 SkillsMP API Key 启用全量搜索。',
        skillsmpKey: 'SkillsMP API Key（可选）',
        githubToken: 'GitHub Token（可选，提高接口限额）',
        repoListEmpty: '尚未添加仓库，当前只显示内置精选目录。',
        marketEmpty: '没有找到匹配的技能',
        marketErrors: '部分来源读取失败：{errors}',
        repoInputInvalid: '请填写 owner/repo 或以 https:// 开头的目录地址',
        presetRepos: '热门仓库一键添加',
        presetHint: '社区高星仓库与中文技能仓库，点击即可加入来源',
        presetAdded: '已添加',
        zhSiteHint: '内置 Skills 中文站 TOP 100（中文说明 + 安装量）',
        loading: '读取技能中…',
        loadFailed: '无法读取技能清单',
        empty: '没有符合条件的技能',
        search: '搜索名称、描述、路径、范围、标签或备注',
        source: '来源',
        scope: '技能范围',
        scopeAll: '全部范围',
        scopeProject: '项目技能',
        scopeGlobal: '全局技能',
        scopeHintAll: '全部范围：各工作区的项目技能 + 全局技能',
        scopeHintProject: '项目技能：只扫描各工作区下的 .dsh/skills 与 .agents/skills，显示路径；引用时仅对应工作区的会话可见',
        scopeHintGlobal: '全局技能：~/.dsh/skills、~/.agents/skills 与内置技能，对所有项目生效',
        currentProject: '当前会话工作区：{cwd} · {count} 个技能',
        projectBadge: '项目',
        globalBadge: '全局',
        currentBadge: '当前',
        byScope: '按范围',
        state: '状态',
        stateFilter: '状态筛选',
        sort: '排序',
        filters: '筛选',
        all: '全部技能',
        favorites: '已收藏',
        model: '模型可调用',
        user: '用户可调用',
        userOnly: '仅用户调用',
        disabled: '已停用',
        nameAsc: '名称 A → Z',
        nameDesc: '名称 Z → A',
        bySource: '按来源',
        modelBadge: '模型',
        userBadge: '用户',
        userOnlyBadge: '仅用户',
        stats: '共 {total} 项 · 项目 {project} · 全局 {global} · 模型 {model} · 用户 {user} · 收藏 {favorites}',
        prev: '上一页',
        next: '下一页',
        page: '第 {page} / {pages} 页',
        detail: '详情',
        openDir: '打开目录',
        copyName: '复制名称',
        copyPath: '复制路径',
        enableModel: '启用模型调用',
        disableModel: '停用模型调用',
        enableUser: '启用用户调用',
        disableUser: '停用用户调用',
        duplicate: '复制为新技能',
        delete: '删除',
        more: '更多操作',
        saveMeta: '保存标签/备注',
        favorite: '收藏',
        unfavorite: '取消收藏',
        tags: '标签（逗号分隔）',
        note: '备注',
        body: '技能正文（SKILL.md）',
        save: '保存正文',
        saved: '已保存',
        copied: '已复制：{text}',
        toggled: '已更新调用开关',
        toggleFailed: '更新调用开关失败',
        created: '技能已创建',
        duplicated: '技能已复制',
        deleted: '技能已删除',
        actionFailed: '操作失败：{error}',
        deleteAskSafe: '确定删除技能文件「{name}」？会先生成 .bak 备份，并可从通知里恢复。',
        restore: '从备份恢复',
        restored: '备份已恢复',
        invalidName: '技能名必须是小写字母、数字和连字符。',
        readOnly: '该技能来源只读，不能修改。',
        notFound: '技能文件不存在或已移动。',
        conflict: '技能文件已被其他改动更新或已同名存在，请刷新后重试。',
        noChange: '调用开关没有变化。',
        noEditableRoot: '没有可写入的技能根目录。',
        tooLarge: '技能文件过大，无法预览。',
        clearFilters: '清除筛选',
        discardAsk: '正文有未保存的修改，仍要关闭吗？',
        newName: '新技能名称（kebab-case）',
        newDesc: '描述',
        root: '保存位置',
        cancel: '取消',
        close: '关闭',
        confirm: '确定',
        noFile: '该技能没有本地文件，无法编辑或删除。',
        incomplete: '部分技能来源未能完成发现，下面只显示已确认的技能。可点「刷新」重试。',
        lastRefresh: '上次刷新：{time}',
        issue: '需检查',
        duplicateName: '同名技能',
        backupDone: '修改前已生成 .bak 备份',
        settingsNav: '技能功能',
        settingsDesc: '这里设置的是「技能管理标签」本身的行为，不是管理某个技能。',
        tabEnabled: '显示插件页「技能」标签',
        tabEnabledHint: '关闭后插件页不再显示该标签，设置仍保留。',
        pageSize: '每页显示条数',
        defaultFilter: '默认状态筛选',
        defaultScope: '默认范围筛选',
        defaultSort: '默认排序',
        showPath: '显示文件路径',
        showSource: '显示来源',
        confirmDanger: '删除前二次确认',
        autoRefresh: '自动刷新技能列表',
        refreshSeconds: '自动刷新间隔（秒）',
        includeNoPath: '显示无本地文件的技能',
        reset: '恢复默认',
      },
      en: {
        tab: 'Skills',
        title: 'Local skill manager',
        desc: 'Lists every discovered DSH skill. Search, filter, favorite, tag, toggle, preview, edit, create and delete from one place.',
        refresh: 'Refresh',
        create: 'New skill',
        addSkill: 'Add skill',
        createHint: 'Create a SKILL.md in a writable skill root',
        fromMarketHint: 'Curated catalog, GitHub repos, JSON catalogs and SkillsMP',
        manageReposHint: 'Add repository URLs and a SkillsMP API key',
        marketTitle: 'Skill marketplace',
        marketDesc: 'Discover and install skills from GitHub repos, third-party catalogs or SkillsMP, with preview before install.',
        backToSkills: 'Back to installed',
        fromMarket: 'Install from repo / marketplace',
        manageRepos: 'Manage skill repositories',
        marketSearch: 'Search skill name, description or source',
        sourceCurated: 'Curated',
        sourceZh: 'Chinese TOP 100',
        sourceGithub: 'GitHub repos',
        sourceCatalog: 'JSON catalogs',
        sourceSkillsmp: 'SkillsMP',
        sourceAll: 'All',
        sourceZhAll: 'Chinese skills',
        sourceMine: 'My sources',
        categoryAll: 'All categories',
        noDescription: 'No description',
        install: 'Install',
        installed: 'Installed',
        preview: 'Preview',
        previewTitle: 'Preview skill',
        installAsk: 'Install skill "{name}" into ~/.dsh/skills? Source: {source}',
        installSuccess: 'Installed: {name}',
        repoAdd: 'Add',
        repoRemove: 'Remove',
        repoPlaceholder: 'owner/repo or https://.../catalog.json',
        repoManageDesc: 'Add GitHub repos (owner/repo) or JSON catalog URLs that return a skill list; optionally add a SkillsMP API key for full search.',
        skillsmpKey: 'SkillsMP API key (optional)',
        githubToken: 'GitHub token (optional, raises API rate limit)',
        repoListEmpty: 'No repositories added yet. Only the built-in curated catalog is shown.',
        marketEmpty: 'No matching skills found',
        marketErrors: 'Some sources failed: {errors}',
        repoInputInvalid: 'Enter owner/repo or an https:// catalog URL',
        presetRepos: 'One-click popular repos',
        presetHint: 'Community top-starred and Chinese skill repos, click to enable',
        presetAdded: 'Added',
        zhSiteHint: 'Built-in Skills Chinese TOP 100 (Chinese summaries + install counts)',
        loading: 'Loading skills…',
        loadFailed: 'Could not load the skill list',
        empty: 'No matching skills',
        search: 'Search name, description, path, scope, tags or notes',
        source: 'Source',
        scope: 'Skill scope',
        scopeAll: 'All scopes',
        scopeProject: 'Project skills',
        scopeGlobal: 'Global skills',
        scopeHintAll: 'All scopes: project skills from every workspace + global skills',
        scopeHintProject: 'Project skills: only .dsh/skills and .agents/skills under each workspace, with paths shown; invocable only by sessions of that workspace',
        scopeHintGlobal: 'Global skills: ~/.dsh/skills, ~/.agents/skills and bundled skills, active for every project',
        currentProject: 'Current session workspace: {cwd} · {count} skills',
        projectBadge: 'project',
        globalBadge: 'global',
        currentBadge: 'current',
        byScope: 'By scope',
        state: 'State',
        stateFilter: 'State filter',
        sort: 'Sort',
        filters: 'Filters',
        all: 'All skills',
        favorites: 'Favorites',
        model: 'Model-invocable',
        user: 'User-invocable',
        userOnly: 'User-only',
        disabled: 'Disabled',
        nameAsc: 'Name A → Z',
        nameDesc: 'Name Z → A',
        bySource: 'By source',
        modelBadge: 'model',
        userBadge: 'user',
        userOnlyBadge: 'user only',
        stats: '{total} total · {project} project · {global} global · {model} model · {user} user · {favorites} favorites',
        prev: 'Previous',
        next: 'Next',
        page: 'Page {page} / {pages}',
        detail: 'Details',
        openDir: 'Open folder',
        copyName: 'Copy name',
        copyPath: 'Copy path',
        enableModel: 'Enable model invocation',
        disableModel: 'Disable model invocation',
        enableUser: 'Enable user invocation',
        disableUser: 'Disable user invocation',
        duplicate: 'Duplicate as new skill',
        delete: 'Delete',
        more: 'More actions',
        saveMeta: 'Save tags & note',
        favorite: 'Favorite',
        unfavorite: 'Unfavorite',
        tags: 'Tags (comma-separated)',
        note: 'Note',
        body: 'Skill body (SKILL.md)',
        save: 'Save body',
        saved: 'Saved',
        copied: 'Copied: {text}',
        toggled: 'Invocation flags updated',
        toggleFailed: 'Could not update invocation flags',
        created: 'Skill created',
        duplicated: 'Skill duplicated',
        deleted: 'Skill deleted',
        actionFailed: 'Action failed: {error}',
        deleteAskSafe: 'Delete the skill file “{name}”? A .bak copy will be saved first and can be restored from the notice.',
        restore: 'Restore from backup',
        restored: 'Backup restored',
        invalidName: 'Skill names must use lowercase letters, digits and hyphens.',
        readOnly: 'This skill source is read-only and cannot be modified.',
        notFound: 'The skill file is missing or has moved.',
        conflict: 'The skill changed elsewhere or the name already exists. Refresh and try again.',
        noChange: 'The invocation flags were already in that state.',
        noEditableRoot: 'No writable skill root is available.',
        tooLarge: 'This skill file is too large to preview.',
        clearFilters: 'Clear filters',
        discardAsk: 'The body has unsaved changes. Close anyway?',
        newName: 'New skill name (kebab-case)',
        newDesc: 'Description',
        root: 'Save location',
        cancel: 'Cancel',
        close: 'Close',
        confirm: 'Confirm',
        noFile: 'This skill has no local file, so it cannot be edited or deleted.',
        incomplete: 'Some skill sources could not be fully discovered. Only confirmed skills are shown. Click Refresh to retry.',
        lastRefresh: 'Last refresh: {time}',
        issue: 'Needs review',
        duplicateName: 'Duplicate name',
        backupDone: 'A .bak copy was saved before the change',
        settingsNav: 'Skill feature',
        settingsDesc: 'These options configure the Skills management tab itself, not an individual skill.',
        tabEnabled: 'Show the Skills tab in Plugins',
        tabEnabledHint: 'Turn off to hide the tab; settings are kept.',
        pageSize: 'Rows per page',
        defaultFilter: 'Default state filter',
        defaultScope: 'Default scope filter',
        defaultSort: 'Default sort',
        showPath: 'Show file paths',
        showSource: 'Show source',
        confirmDanger: 'Confirm before deleting',
        autoRefresh: 'Refresh the skill list automatically',
        refreshSeconds: 'Auto-refresh interval (seconds)',
        includeNoPath: 'Include skills without a local file',
        reset: 'Restore defaults',
      },
    }

    function normalizeSkillSettings(raw) {
      const value = raw !== null && typeof raw === 'object' ? raw : {}
      const pageSize = Number(value.pageSize)
      const refreshSeconds = Number(value.refreshSeconds)
      const filters = ['all', 'favorites', 'model', 'user', 'userOnly', 'disabled']
      const scopes = ['all', 'project', 'global']
      const sorts = ['name', 'nameDesc', 'source', 'scope']
      return {
        tabEnabled: value.tabEnabled !== false,
        pageSize: Number.isFinite(pageSize) ? Math.max(10, Math.min(200, Math.round(pageSize))) : SKILL_DEFAULTS.pageSize,
        defaultFilter: filters.includes(value.defaultFilter) ? value.defaultFilter : SKILL_DEFAULTS.defaultFilter,
        defaultScope: scopes.includes(value.defaultScope) ? value.defaultScope : SKILL_DEFAULTS.defaultScope,
        defaultSort: sorts.includes(value.defaultSort) ? value.defaultSort : SKILL_DEFAULTS.defaultSort,
        showPath: value.showPath !== false,
        showSource: value.showSource !== false,
        confirmDanger: value.confirmDanger !== false,
        autoRefresh: value.autoRefresh === true,
        refreshSeconds: Number.isFinite(refreshSeconds) ? Math.max(5, Math.min(3600, Math.round(refreshSeconds))) : SKILL_DEFAULTS.refreshSeconds,
        includeNoPath: value.includeNoPath !== false,
        meta: value.meta !== null && typeof value.meta === 'object' && !Array.isArray(value.meta) ? value.meta : {},
      }
    }

    function readSkillSettings() {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY)
        return normalizeSkillSettings(raw === null ? null : JSON.parse(raw))
      } catch {
        return { ...SKILL_DEFAULTS, meta: {} }
      }
    }

    let skillSettings = null
    const skillListeners = new Set()
    function getSkillSettings() {
      if (skillSettings === null) skillSettings = readSkillSettings()
      return skillSettings
    }
    function subscribeSkillSettings(listener) {
      skillListeners.add(listener)
      return () => { skillListeners.delete(listener) }
    }
    function commitSkillSettings(patch) {
      const next = normalizeSkillSettings({ ...getSkillSettings(), ...patch })
      skillSettings = next
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch {}
      for (const listener of [...skillListeners]) {
        try { listener() } catch {}
      }
      return next
    }
    function useSkillSettings() {
      return useSyncExternalStore(subscribeSkillSettings, getSkillSettings, getSkillSettings)
    }
    function skillMetaKey(skill) {
      // A local file is identified by its canonical Host path; skills without a
      // local file (bundled / runtime / provider-only) fall back to every
      // distinguishing field so two same-named entries never share a key.
      const anchor = skill.hostPath || skill.path
        || `${skill.provider}|${skill.source}|${skill.scope}|${skill.cwd}`
      return `${skill.name}|${anchor}`
    }
    function skillMeta(settings, skill) {
      const value = settings.meta && settings.meta[skillMetaKey(skill)]
      return value !== null && typeof value === 'object' ? value : {}
    }
    function updateSkillMeta(skill, patch) {
      const current = getSkillSettings()
      const key = skillMetaKey(skill)
      const previous = current.meta && current.meta[key] && typeof current.meta[key] === 'object' ? current.meta[key] : {}
      commitSkillSettings({ meta: { ...current.meta, [key]: { ...previous, ...patch } } })
    }

    async function api(path, options) {
      const response = await fetch(path, options)
      const value = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(value.error || `HTTP ${response.status}`)
      return value
    }
    function post(path, body, signal) {
      return api(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      })
    }
    async function copyText(text, t) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text)
        } else {
          const input = document.createElement('textarea')
          input.value = text
          input.style.position = 'fixed'
          input.style.opacity = '0'
          document.body.appendChild(input)
          input.select()
          document.execCommand('copy')
          input.remove()
        }
        return t('copied', { text })
      } catch (error) {
        return t('actionFailed', { error: error instanceof Error ? error.message : String(error) })
      }
    }
    function friendlyError(error, t) {
      const message = error instanceof Error ? error.message : String(error)
      if (/invalid skill name|kebab/i.test(message)) return t('invalidName')
      if (/read-only|bundled|runtime/i.test(message)) return t('readOnly')
      if (/not found|missing|no longer/i.test(message)) return t('notFound')
      if (/changed since|version is missing|stale|already exists/i.test(message)) return t('conflict')
      if (/too large/i.test(message)) return t('tooLarge')
      return t('actionFailed', { error: message })
    }
    function directoryOf(path) {
      const cut = Math.max(String(path).lastIndexOf('/'), String(path).lastIndexOf('\\'))
      return cut > 0 ? String(path).slice(0, cut) : String(path)
    }

    const fieldStyle = {
      width: '100%', boxSizing: 'border-box', padding: '6px 8px', font: 'inherit', fontSize: 12,
      border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
      background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
    }
    const buttonStyle = (primary) => ({
      padding: '5px 10px', font: 'inherit', fontSize: 12, cursor: 'pointer',
      border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
      background: primary ? 'var(--dsw-alias-button-primary-fill)' : 'transparent',
      color: primary ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-label-primary)',
    })

    const SKILLS_STYLE_ID = 'dsh-local-suite-skills-css'
    const SKILLS_CSS = `
[data-local-suite-skills-tab].lsk-root {
  display: flex; flex-direction: column; gap: 14px; width: 100%; box-sizing: border-box;
  font-family: var(--dsw-font-family); color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-head {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
[data-local-suite-skills-tab] .lsk-head-main {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0;
}
[data-local-suite-skills-tab] .lsk-head-icon {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
  color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-title {
  margin: 0; font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-desc {
  font-size: 12px; color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-head-actions {
  display: flex; align-items: center; gap: 8px; margin-left: auto;
}
[data-local-suite-skills-tab] .lsk-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  height: 30px; padding: 0 12px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 12px; line-height: 1; white-space: nowrap; cursor: pointer;
  transition: background .15s ease, border-color .15s ease, opacity .15s ease;
}
[data-local-suite-skills-tab] .lsk-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
[data-local-suite-skills-tab] .lsk-btn:disabled { opacity: .5; cursor: default; }
[data-local-suite-skills-tab] .lsk-btn-primary {
  background: var(--dsw-alias-button-primary-fill);
  border-color: transparent;
  color: var(--dsw-alias-label-primary-foreground);
}
[data-local-suite-skills-tab] .lsk-btn-primary:hover:not(:disabled) {
  opacity: .9; background: var(--dsw-alias-button-primary-fill);
}
[data-local-suite-skills-tab] .lsk-btn-icon { width: 30px; padding: 0; font-size: 14px; }
[data-local-suite-skills-tab] .lsk-btn.is-filter-active { border-color: var(--dsw-alias-label-primary); }
[data-local-suite-skills-tab] .lsk-filter-dot { color: var(--dsw-alias-label-primary); font-size: 14px; }
[data-local-suite-skills-tab] .lsk-chevron { font-size: 10px; opacity: .75; }

[data-local-suite-skills-tab] .lsk-subnav {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
[data-local-suite-skills-tab] .lsk-subnav-tabs { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
[data-local-suite-skills-tab] .lsk-tab {
  position: relative; border: 0; background: transparent; padding: 8px 2px 10px;
  font: inherit; font-size: 13px; color: var(--dsw-alias-label-secondary);
  white-space: nowrap; cursor: pointer; transition: color .15s ease;
}
[data-local-suite-skills-tab] .lsk-tab:hover { color: var(--dsw-alias-label-primary); }
[data-local-suite-skills-tab] .lsk-tab[aria-selected="true"] {
  color: var(--dsw-alias-label-primary); font-weight: 600;
}
[data-local-suite-skills-tab] .lsk-tab[aria-selected="true"]::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px;
  border-radius: 2px; background: var(--dsw-alias-label-primary);
}

[data-local-suite-skills-tab] .lsk-search-row {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
}
[data-local-suite-skills-tab] .lsk-search {
  display: flex; align-items: center; gap: 8px; flex: 1 1 260px; min-width: 200px;
  height: 36px; padding: 0 12px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1);
}
[data-local-suite-skills-tab] .lsk-search:focus-within { border-color: var(--dsw-alias-border-l2); }
[data-local-suite-skills-tab] .lsk-search-icon {
  display: inline-flex; align-items: center; flex: 0 0 auto;
  color: var(--dsw-alias-label-tertiary);
}
[data-local-suite-skills-tab] .lsk-search input {
  flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
  font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-search input::placeholder { color: var(--dsw-alias-label-tertiary); }

[data-local-suite-skills-tab] .lsk-advanced {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 10px 14px; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px; background: var(--dsw-alias-bg-layer-1);
}
[data-local-suite-skills-tab] .lsk-advanced label {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12px; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
[data-local-suite-skills-tab] .lsk-advanced select {
  height: 28px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px; background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px;
}
[data-local-suite-skills-tab] .lsk-advanced input[type="checkbox"] {
  accent-color: var(--dsw-alias-label-primary); margin: 0;
}
[data-local-suite-skills-tab] .lsk-advanced .lsk-btn { margin-left: auto; height: 28px; }

[data-local-suite-skills-tab] .lsk-chips-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
}
[data-local-suite-skills-tab] .lsk-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
[data-local-suite-skills-tab] .lsk-chip {
  border: 1px solid transparent; border-radius: 999px; background: transparent;
  padding: 5px 10px; font: inherit; font-size: 12px; line-height: 1.3;
  color: var(--dsw-alias-label-secondary); white-space: nowrap; cursor: pointer;
  transition: background .15s ease, color .15s ease, border-color .15s ease;
}
[data-local-suite-skills-tab] .lsk-chip:hover {
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-chip[aria-pressed="true"] {
  border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-weight: 500;
}
[data-local-suite-skills-tab] .lsk-subtle {
  font-size: 11px; color: var(--dsw-alias-label-tertiary);
}

[data-local-suite-skills-tab] .lsk-meta {
  display: flex; flex-direction: column; gap: 2px;
  font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}
[data-local-suite-skills-tab] .lsk-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px;
}
[data-local-suite-skills-tab] .lsk-card {
  display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 14px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); box-sizing: border-box;
  transition: border-color .15s ease, box-shadow .15s ease;
}
[data-local-suite-skills-tab] .lsk-card:hover {
  border-color: var(--dsw-alias-border-l2); box-shadow: var(--dsw-elevation-soft);
}
[data-local-suite-skills-tab] .lsk-card-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
[data-local-suite-skills-tab] .lsk-avatar {
  flex: 0 0 auto; width: 32px; height: 32px; border-radius: 9px;
  display: grid; place-items: center; font-size: 14px; font-weight: 700;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-avatar.is-project {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-card-title-wrap {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;
}
[data-local-suite-skills-tab] .lsk-card-title {
  display: flex; align-items: center; gap: 4px; min-width: 0;
  font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-card-title strong {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-star { color: var(--dsw-alias-label-secondary); font-size: 12px; }
[data-local-suite-skills-tab] .lsk-card-sub {
  font-size: 11px; color: var(--dsw-alias-label-tertiary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-card-action { height: 26px; padding: 0 10px; font-size: 11px; }
[data-local-suite-skills-tab] .lsk-card-tags { display: flex; flex-wrap: wrap; gap: 4px; }
[data-local-suite-skills-tab] .lsk-pill {
  display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 16px;
  white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-pill-current {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-pill-warn {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent);
  color: var(--dsw-alias-state-error-primary);
}
[data-local-suite-skills-tab] .lsk-card-desc {
  margin: 0; flex: 1; font-size: 12px; line-height: 1.55;
  color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
[data-local-suite-skills-tab] .lsk-card-path {
  font-size: 10px; line-height: 1.4; color: var(--dsw-alias-label-tertiary);
  font-family: var(--dsw-font-family-monospace, monospace);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-card-path.is-project {
  color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-card-note {
  font-size: 11px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
}
[data-local-suite-skills-tab] .lsk-card-foot {
  display: flex; align-items: center; flex-wrap: wrap; gap: 4px;
  padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1);
}
[data-local-suite-skills-tab] .lsk-mini-btn {
  border: 0; background: transparent; padding: 3px 6px; border-radius: 6px;
  font: inherit; font-size: 11px; color: var(--dsw-alias-label-secondary);
  cursor: pointer; white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-mini-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-more-actions {
  display: flex; flex-wrap: wrap; gap: 4px; width: 100%; padding-top: 4px;
}
[data-local-suite-skills-tab] .lsk-empty {
  display: flex; align-items: center; justify-content: center; gap: 10px;
  padding: 36px 16px; border: 1px dashed var(--dsw-alias-border-l1);
  border-radius: 12px; font-size: 12px; color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-pager {
  display: flex; align-items: center; justify-content: center; gap: 10px;
  padding-top: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-add-wrap { position: relative; }
[data-local-suite-skills-tab] .lsk-btn-split {
  gap: 0; padding: 0; overflow: hidden;
}
[data-local-suite-skills-tab] .lsk-btn-split > span:first-child {
  padding: 0 12px;
}
[data-local-suite-skills-tab] .lsk-btn-split > span:last-child {
  padding: 0 9px;
  border-left: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary-foreground) 25%, transparent);
  display: inline-flex; align-items: center; justify-content: center;
}
[data-local-suite-skills-tab] .lsk-add-menu {
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 30;
  min-width: 300px; padding: 8px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-base); box-shadow: var(--dsw-elevation-soft);
  display: flex; flex-direction: column; gap: 2px;
}
[data-local-suite-skills-tab] .lsk-add-item {
  display: flex; align-items: flex-start; gap: 10px;
  border: 0; background: transparent; padding: 10px 12px; border-radius: 8px;
  text-align: left; font: inherit;
  color: var(--dsw-alias-label-primary); cursor: pointer;
}
[data-local-suite-skills-tab] .lsk-add-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
[data-local-suite-skills-tab] .lsk-add-icon {
  flex: 0 0 auto; margin-top: 1px;
  color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-add-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
[data-local-suite-skills-tab] .lsk-add-title { font-size: 13px; font-weight: 600; line-height: 1.3; }
[data-local-suite-skills-tab] .lsk-add-sub { font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }
[data-local-suite-skills-tab] .lsk-code {
  max-height: 46vh; overflow: auto; padding: 12px; margin: 0;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family-monospace, monospace); font-size: 11px;
  line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere;
}
[data-local-suite-skills-tab] .lsk-repo-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 0; border-bottom: 1px solid var(--dsw-alias-border-l1);
  font-size: 12px; color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-preset-grid {
  display: flex; flex-wrap: wrap; gap: 6px;
}
[data-local-suite-skills-tab] .lsk-preset {
  display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 11px; cursor: pointer;
}
[data-local-suite-skills-tab] .lsk-preset:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
[data-local-suite-skills-tab] .lsk-preset:disabled { opacity: .55; cursor: default; }
[data-local-suite-skills-tab] .lsk-preset-meta { color: var(--dsw-alias-label-secondary); }
`

    function GridIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 14 14', fill: 'currentColor', 'aria-hidden': 'true',
      }, [
        h('rect', { key: 'a', x: 1, y: 1, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'b', x: 5.5, y: 1, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'c', x: 10, y: 1, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'd', x: 1, y: 5.5, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'e', x: 5.5, y: 5.5, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'f', x: 10, y: 5.5, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'g', x: 1, y: 10, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'h', x: 5.5, y: 10, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'i', x: 10, y: 10, width: 3, height: 3, rx: 0.6 }),
      ])
    }

    function SearchIcon() {
      return h('svg', {
        className: 'lsk-search-icon', width: 14, height: 14, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', 'aria-hidden': 'true',
      }, [
        h('circle', { key: 'c', cx: 7, cy: 7, r: 4.5 }),
        h('path', { key: 'p', d: 'M10.5 10.5L14 14' }),
      ])
    }

    function SkillMenuIcon({ kind }) {
      const common = {
        className: 'lsk-add-icon', width: 16, height: 16, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.5,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      }
      if (kind === 'create') return h('svg', common, [
        h('path', { key: 'a', d: 'M9.5 1.5H3.5A1.5 1.5 0 0 0 2 3v10a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 14 13V6z' }),
        h('path', { key: 'b', d: 'M9.5 1.5V6H14M8 9v4M6 11h4' }),
      ])
      if (kind === 'market') return h('svg', common, [
        h('path', { key: 'a', d: 'M2 5.5h12M3 5.5l1-3h8l1 3M3.5 5.5v8a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-8M6 9.5h4' }),
      ])
      return h('svg', common, [
        h('path', { key: 'a', d: 'M2 4.5h12M2 8h12M2 11.5h12' }),
        h('circle', { key: 'b', cx: 5.5, cy: 4.5, r: 1.5, fill: 'var(--dsw-alias-bg-base)' }),
        h('circle', { key: 'c', cx: 10.5, cy: 8, r: 1.5, fill: 'var(--dsw-alias-bg-base)' }),
        h('circle', { key: 'd', cx: 6.5, cy: 11.5, r: 1.5, fill: 'var(--dsw-alias-bg-base)' }),
      ])
    }

    function Modal({ title, onClose, children, wide, closeLabel }) {
      const dialogRef = useRef(null)
      const closeRef = useRef(onClose)
      closeRef.current = onClose
      useEffect(() => {
        const previous = document.activeElement
        const dialog = dialogRef.current
        const focusables = () => Array.from(dialog
          ? dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
          : []).filter((element) => !element.disabled)
        const initial = dialog && (dialog.querySelector('[data-autofocus]') ?? focusables()[0])
        if (initial && typeof initial.focus === 'function') initial.focus()
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            closeRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const list = focusables()
          if (list.length === 0) return
          const first = list[0]
          const last = list[list.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('keydown', onKey, true)
          if (previous && previous !== document.body && typeof previous.focus === 'function' && document.contains(previous)) {
            try { previous.focus() } catch {}
          }
        }
      }, [])
      return h('div', {
        role: 'presentation',
        style: {
          position: 'fixed', inset: 0, zIndex: 2147483005, display: 'flex',
          alignItems: 'center', justifyContent: 'center', background: 'var(--dsw-alias-bg-mask-1)',
        },
        onClick: onClose,
      }, h('div', {
        ref: dialogRef, role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
        style: {
          width: wide ? 'min(760px, calc(100vw - 32px))' : 'min(440px, calc(100vw - 32px))',
          maxHeight: '80vh', overflow: 'auto', boxSizing: 'border-box', padding: 16,
          borderRadius: 'var(--dsw-radius-lg)', border: '1px solid var(--dsw-alias-border-l2)',
          background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
          boxShadow: 'var(--dsw-elevation-prominent)', fontFamily: 'var(--dsw-font-family)',
        },
        onClick: (event) => event.stopPropagation(),
      }, [
        h('div', {
          key: 'head', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
        }, [
          h('strong', { key: 'title', style: { fontSize: 14 } }, title),
          h('button', {
            key: 'close', type: 'button', 'aria-label': closeLabel || 'Close',
            style: buttonStyle(false), onClick: onClose,
          }, '×'),
        ]),
        children,
      ]))
    }

    function SkillsTab(props) {
      const { t, ctx } = props
      const settings = useSkillSettings()
      const [skills, setSkills] = useState([])
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [query, setQuery] = useState('')
      const [filter, setFilter] = useState(settings.defaultFilter)
      const [scopeFilter, setScopeFilter] = useState(settings.defaultScope)
      const [sort, setSort] = useState(settings.defaultSort)
      const [page, setPage] = useState(1)
      const [token, setToken] = useState(0)
      const [detail, setDetail] = useState(null)
      const [createOpen, setCreateOpen] = useState(false)
      const [newName, setNewName] = useState('')
      const [newDesc, setNewDesc] = useState('')
      const [newRoot, setNewRoot] = useState('')
      const [notice, setNotice] = useState('')
      const [complete, setComplete] = useState(true)
      const [lastRefresh, setLastRefresh] = useState('')
      const [roots, setRoots] = useState([])
      const [rootInfo, setRootInfo] = useState([])
      const [currentProject, setCurrentProject] = useState(null)
      const [detailNotice, setDetailNotice] = useState('')
      const [detailError, setDetailError] = useState(false)
      const [restore, setRestore] = useState(null)
      const [deleteTarget, setDeleteTarget] = useState(null)
      const [busy, setBusy] = useState(false)
      const [expanded, setExpanded] = useState(new Set())
      const [filtersOpen, setFiltersOpen] = useState(false)
      const [view, setView] = useState('installed')
      const [addMenuOpen, setAddMenuOpen] = useState(false)
      const [marketQuery, setMarketQuery] = useState('')
      const [marketSource, setMarketSource] = useState('all')
      const [marketCategory, setMarketCategory] = useState('all')
      const [categories, setCategories] = useState([])
      const [marketRows, setMarketRows] = useState([])
      const [presets, setPresets] = useState([])
      const [marketErrors, setMarketErrors] = useState([])
      const [marketLoading, setMarketLoading] = useState(false)
      const [marketToken, setMarketToken] = useState(0)
      const [repoModalOpen, setRepoModalOpen] = useState(false)
      const [repoList, setRepoList] = useState([])
      const [repoInput, setRepoInput] = useState('')
      const [repoType, setRepoType] = useState('github')
      const [skillsmpKey, setSkillsmpKey] = useState('')
      const [githubToken, setGithubToken] = useState('')
      const [marketPreview, setMarketPreview] = useState(null)
      const [installTarget, setInstallTarget] = useState(null)
      // A ref guards against same-frame double clicks: state updates are async.
      const busyRef = useRef(false)
      const detailRequestRef = useRef(0)

      useEffect(() => { setFilter(settings.defaultFilter) }, [settings.defaultFilter])
      useEffect(() => { setScopeFilter(settings.defaultScope) }, [settings.defaultScope])
      useEffect(() => {
        if (!['all', 'project', 'global'].includes(scopeFilter)) setScopeFilter('all')
      }, [scopeFilter])
      useEffect(() => { setSort(settings.defaultSort) }, [settings.defaultSort])
      useEffect(() => { setPage(1) }, [settings.pageSize, settings.includeNoPath])

      const REPOS_KEY = 'dsh-local-suite:skill-repos:v1'
      useEffect(() => {
        try {
          const saved = JSON.parse(localStorage.getItem(REPOS_KEY) || '{}')
          setRepoList(Array.isArray(saved.repos) ? saved.repos : [])
          setSkillsmpKey(typeof saved.skillsmpKey === 'string' ? saved.skillsmpKey : '')
          setGithubToken(typeof saved.githubToken === 'string' ? saved.githubToken : '')
        } catch {}
      }, [])
      function saveRepos(nextRepos, nextKey, nextToken = githubToken) {
        setRepoList(nextRepos)
        setSkillsmpKey(nextKey)
        setGithubToken(nextToken)
        try {
          localStorage.setItem(REPOS_KEY, JSON.stringify({ repos: nextRepos, skillsmpKey: nextKey, githubToken: nextToken }))
        } catch {}
        setMarketToken((value) => value + 1)
      }
      useEffect(() => {
        if (view !== 'market') return
        const controller = new AbortController()
        setMarketLoading(true)
        setMarketErrors([])
        const allowedHosts = repoList.filter((item) => item.type === 'catalog')
          .map((item) => { try { return new URL(item.value).hostname } catch { return '' } })
          .filter(Boolean)
        post('/api/local-suite/skill-market-search', {
          query: marketQuery.trim(),
          sources: marketSource === 'all'
            ? ['zhAll', 'curated', 'mine']
            : [marketSource === 'zhAll' || marketSource === 'curated' || marketSource === 'mine' ? marketSource : 'mine'],
          repos: repoList.filter((item) => item.type === 'github').map((item) => item.value),
          catalogs: repoList.filter((item) => item.type === 'catalog').map((item) => item.value),
          skillsmpKey: skillsmpKey.trim(),
          githubToken: githubToken.trim(),
          allowedHosts,
          limit: 160,
        }, controller.signal)
          .then((value) => {
            setMarketRows(Array.isArray(value.skills) ? value.skills : [])
            setMarketErrors(Array.isArray(value.errors) ? value.errors : [])
            if (Array.isArray(value.presets)) setPresets(value.presets)
            if (Array.isArray(value.categories)) setCategories(value.categories)
          })
          .catch((failure) => {
            if (controller.signal.aborted) return
            setMarketRows([])
            setMarketErrors([friendlyError(failure, t)])
          })
          .finally(() => { if (!controller.signal.aborted) setMarketLoading(false) })
        return () => controller.abort()
      }, [view, marketQuery, marketSource, marketToken, repoList, skillsmpKey, githubToken, t])

      function openMarketPreview(item) {
        setMarketPreview({ ...item, loading: true, content: '' })
        let hostname = ''
        try { hostname = new URL(item.rawUrl).hostname } catch { return }
        post('/api/local-suite/skill-market-preview', {
          rawUrl: item.rawUrl,
          allowedHosts: [hostname],
        }).then((value) => {
          setMarketPreview((current) => current && current.rawUrl === item.rawUrl
            ? { ...current, ...value, loading: false } : current)
        }).catch((failure) => {
          setMarketPreview((current) => current && current.rawUrl === item.rawUrl
            ? { ...current, loading: false, error: friendlyError(failure, t) } : current)
        })
      }

      function confirmInstall() {
        const target = installTarget
        if (target === null) return
        let hostname = ''
        try { hostname = new URL(target.rawUrl).hostname } catch { return }
        return withBusy(async () => {
          try {
            await post('/api/local-suite/skill-market-install', {
              rawUrl: target.rawUrl,
              name: target.name,
              allowedHosts: [hostname],
            })
            setNotice(t('installSuccess', { name: target.name }))
            setInstallTarget(null)
            setMarketPreview(null)
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(friendlyError(failure, t))
          }
        })
      }

      function addRepository() {
        const value = repoInput.trim()
        const isGithub = repoType === 'github'
        const valid = isGithub
          ? /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)
          : /^https:\/\/[A-Za-z0-9.-]+/.test(value)
        if (!valid) { setNotice(t('repoInputInvalid')); return }
        if (repoList.some((item) => item.type === repoType && item.value === value)) return
        saveRepos([...repoList, { type: repoType, value }], skillsmpKey)
        setRepoInput('')
      }

      useEffect(() => {
        const controller = new AbortController()
        setLoading(true)
        setError('')
        api('/api/local-suite/skills', { signal: controller.signal })
          .then((value) => {
            setSkills(Array.isArray(value.skills) ? value.skills : [])
            setComplete(value.complete !== false)
            setRoots(Array.isArray(value.roots) ? value.roots : [])
            setRootInfo(Array.isArray(value.rootInfo) ? value.rootInfo : [])
            const projects = Array.isArray(value.projects) ? value.projects : []
            setCurrentProject(projects.find((project) => project.current) ?? null)
            setLastRefresh(new Date().toLocaleString())
            setLoading(false)
          })
          .catch((failure) => {
            if (controller.signal.aborted) return
            setError(t('loadFailed') + ' · ' + (failure instanceof Error ? failure.message : String(failure)))
            setLoading(false)
          })
        return () => controller.abort()
      }, [token])

      useEffect(() => {
        if (!settings.autoRefresh) return undefined
        const timer = setInterval(() => setToken((value) => value + 1), settings.refreshSeconds * 1000)
        return () => clearInterval(timer)
      }, [settings.autoRefresh, settings.refreshSeconds])

      const baseSkills = useMemo(
        () => skills.filter((skill) => settings.includeNoPath || skill.path),
        [skills, settings.includeNoPath],
      )
      const filterCounts = useMemo(() => ({
        all: baseSkills.length,
        favorites: baseSkills.filter((skill) => skillMeta(settings, skill).favorite === true).length,
        model: baseSkills.filter((skill) => skill.modelInvocable).length,
        user: baseSkills.filter((skill) => skill.userInvocable).length,
        userOnly: baseSkills.filter((skill) => skill.userInvocable && !skill.modelInvocable).length,
        disabled: baseSkills.filter((skill) => !skill.modelInvocable || !skill.userInvocable).length,
      }), [baseSkills, settings])
      const scopeCounts = useMemo(() => ({
        all: baseSkills.length,
        project: baseSkills.filter((skill) => skill.scope === 'project').length,
        global: baseSkills.filter((skill) => skill.scope === 'global').length,
      }), [baseSkills])
      const advancedActive = sort !== settings.defaultSort
        || settings.showPath !== SKILL_DEFAULTS.showPath
        || settings.showSource !== SKILL_DEFAULTS.showSource
      const filterTabs = [
        ['all', t('all')], ['favorites', t('favorites')], ['model', t('model')],
        ['user', t('user')], ['userOnly', t('userOnly')], ['disabled', t('disabled')],
      ]
      const scopeChips = [
        ['all', t('scopeAll')], ['project', t('scopeProject')], ['global', t('scopeGlobal')],
      ]
      function scopeChipTitle(value) {
        if (value === 'project') return t('scopeHintProject')
        if (value === 'global') return t('scopeHintGlobal')
        return t('scopeHintAll')
      }

      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()
        let rows = baseSkills
        if (needle !== '') {
          rows = rows.filter((skill) => {
            const meta = skillMeta(settings, skill)
            const scopeWords = [
              skill.scope === 'project' ? t('scopeProject') : t('scopeGlobal'),
              skill.current ? t('currentBadge') : '',
            ]
            const text = [skill.name, skill.description, skill.whenToUse, skill.path, skill.source, skill.sourceLabel, ...scopeWords, meta.tags, meta.note]
              .filter(Boolean).join(' ').toLowerCase()
            return text.includes(needle)
          })
        }
        if (filter === 'favorites') rows = rows.filter((skill) => skillMeta(settings, skill).favorite === true)
        else if (filter === 'model') rows = rows.filter((skill) => skill.modelInvocable)
        else if (filter === 'user') rows = rows.filter((skill) => skill.userInvocable)
        else if (filter === 'userOnly') rows = rows.filter((skill) => skill.userInvocable && !skill.modelInvocable)
        else if (filter === 'disabled') rows = rows.filter((skill) => !skill.modelInvocable || !skill.userInvocable)
        if (scopeFilter === 'project') rows = rows.filter((skill) => skill.scope === 'project')
        else if (scopeFilter === 'global') rows = rows.filter((skill) => skill.scope === 'global')
        else if (scopeFilter === 'current') rows = rows.filter((skill) => skill.current === true)
        if (sort === 'source') rows.sort((a, b) => a.source.localeCompare(b.source) || a.name.localeCompare(b.name))
        else if (sort === 'scope') rows.sort((a, b) => String(a.scope).localeCompare(String(b.scope)) || a.name.localeCompare(b.name))
        else if (sort === 'nameDesc') rows.sort((a, b) => b.name.localeCompare(a.name))
        else rows.sort((a, b) => a.name.localeCompare(b.name))
        return rows
      }, [baseSkills, query, filter, scopeFilter, sort, settings, t])

      const pages = Math.max(1, Math.ceil(filtered.length / settings.pageSize))
      const currentPage = Math.min(page, pages)
      const rows = filtered.slice((currentPage - 1) * settings.pageSize, currentPage * settings.pageSize)
      const stats = {
        total: filtered.length,
        project: filtered.filter((skill) => skill.scope === 'project').length,
        global: filtered.filter((skill) => skill.scope === 'global').length,
        model: filtered.filter((skill) => skill.modelInvocable).length,
        user: filtered.filter((skill) => skill.userInvocable).length,
        favorites: filtered.filter((skill) => skillMeta(settings, skill).favorite === true).length,
      }
      const duplicateNames = useMemo(() => {
        const counts = new Map()
        for (const skill of skills) counts.set(skill.name, (counts.get(skill.name) ?? 0) + 1)
        return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([name]) => name))
      }, [skills])

      async function openDetail(skill) {
        if (!skill.path) { setNotice(t('noFile')); return }
        const requestId = ++detailRequestRef.current
        setDetailNotice('')
        setDetailError(false)
        try {
          const value = await api('/api/local-suite/skill-file?path=' + encodeURIComponent(skill.path))
          // Ignore a slow answer if the user has opened another skill since.
          if (detailRequestRef.current !== requestId) return
          const meta = skillMeta(getSkillSettings(), skill)
          const tags = Array.isArray(meta.tags) ? meta.tags.join(', ') : ''
          const note = meta.note || ''
          setDetail({
            skill,
            content: value.content,
            original: value.content,
            version: value.version,
            tags, tagsOriginal: tags,
            note, noteOriginal: note,
          })
        } catch (failure) {
          if (detailRequestRef.current !== requestId) return
          setNotice(friendlyError(failure, t))
        }
      }

      function closeDetail() {
        const dirty = detail !== null && (detail.content !== detail.original
          || detail.tags !== detail.tagsOriginal || detail.note !== detail.noteOriginal)
        if (dirty && !window.confirm(t('discardAsk'))) return
        detailRequestRef.current += 1
        setDetail(null)
        setDetailNotice('')
        setDetailError(false)
      }

      function clearFilters() {
        setQuery('')
        setFilter('all')
        setScopeFilter('all')
        setSort(settings.defaultSort)
        setPage(1)
      }

      async function withBusy(work) {
        if (busyRef.current) return
        busyRef.current = true
        setBusy(true)
        try { await work() } finally {
          busyRef.current = false
          setBusy(false)
        }
      }

      function toggle(skill, key, value) {
        return withBusy(async () => {
          try {
            const result = await post('/api/local-suite/skill-toggle', {
              path: skill.path,
              modelInvocable: key === 'modelInvocable' ? value : skill.modelInvocable,
              userInvocable: key === 'userInvocable' ? value : skill.userInvocable,
            })
            if (result.changed === false) {
              setNotice(t('noChange'))
            } else {
              setSkills((current) => current.map((item) => item === skill
                ? { ...item, [key]: value, version: result.version ?? item.version } : item))
              setNotice(t('toggled') + (result.backupPath ? ' · ' + t('backupDone') : ''))
            }
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(t('toggleFailed') + ' · ' + friendlyError(failure, t))
          }
        })
      }

      function askDelete(skill) {
        if (!skill.path) { setNotice(t('noFile')); return }
        if (getSkillSettings().confirmDanger) setDeleteTarget(skill)
        else void deleteSkill(skill)
      }

      function deleteSkill(skill) {
        return withBusy(async () => {
          try {
            const result = await post('/api/local-suite/skill-delete', {
              path: skill.path,
              version: skill.version,
            })
            setNotice(t('deleted') + (result.backupPath ? ' · ' + t('backupDone') : ''))
            setRestore(result.backupPath ? { path: skill.path, backupPath: result.backupPath } : null)
            setDeleteTarget(null)
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(friendlyError(failure, t))
            setDeleteTarget(null)
          }
        })
      }

      function confirmDelete() {
        if (deleteTarget === null) return
        return deleteSkill(deleteTarget)
      }

      function restoreBackup() {
        if (restore === null) return
        const pendingRestore = restore
        return withBusy(async () => {
          try {
            await post('/api/local-suite/skill-restore', pendingRestore)
            setNotice(t('restored'))
            setRestore(null)
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(friendlyError(failure, t))
          }
        })
      }

      function createSkill() {
        return withBusy(async () => {
          const root = newRoot || defaultSkillRoot()
          if (!root) { setNotice(t('noEditableRoot')); return }
          try {
            await post('/api/local-suite/skill-create', {
              name: newName.trim(), description: newDesc.trim(), root,
            })
            setCreateOpen(false)
            setNewName('')
            setNewDesc('')
            setNotice(t('created'))
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(friendlyError(failure, t))
          }
        })
      }

      function defaultSkillRoot() {
        const writable = rootInfo.filter((root) => root.editable !== false)
        const current = writable.find((root) => root.current === true && root.scope === 'project')
        return current?.path ?? writable[0]?.path ?? ''
      }

      function writableRoots() {
        return roots.filter((root) => {
          const info = rootInfo.find((item) => item.path === root)
          return !info || info.editable !== false
        })
      }

      function rootLabel(root) {
        const info = rootInfo.find((item) => item.path === root)
        if (!info) return root
        if (info.scope === 'global') return `${t('globalBadge')} · ${info.label || info.path}`
        const cwd = String(info.cwd || '')
        const parts = cwd.split(/[\\/]/).filter(Boolean)
        const workspace = parts[parts.length - 1] || cwd
        const prefix = info.current ? `[${t('currentBadge')}] ` : ''
        return `${prefix}${workspace} · ${info.label || info.path}`
      }

      function saveMeta() {
        if (detail === null) return
        updateSkillMeta(detail.skill, {
          tags: detail.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
          note: detail.note,
        })
        setDetail((current) => current === null ? current : {
          ...current, tagsOriginal: current.tags, noteOriginal: current.note,
        })
        setDetailNotice(t('saved'))
        setDetailError(false)
      }

      function saveDetail() {
        if (detail === null || detail.skill.editable === false) return
        const submitted = detail
        return withBusy(async () => {
          try {
            const result = await post('/api/local-suite/skill-save', {
              path: submitted.skill.path,
              content: submitted.content,
              version: submitted.version,
            })
            const message = t('saved') + (result.backupPath ? ' · ' + t('backupDone') : '')
            setNotice(message)
            setDetailNotice(message)
            setDetailError(false)
            setDetail((current) => {
              if (current === null || current.skill.path !== submitted.skill.path) return current
              const unchanged = current.content === submitted.content
              return {
                ...current,
                version: result.version,
                original: submitted.content,
                // Keep anything typed while the request was in flight.
                content: unchanged ? submitted.content : current.content,
                // Tags and notes live in localStorage and are saved by saveMeta,
                // not by this request, so their dirty markers stay untouched.
              }
            })
            setToken((value) => value + 1)
          } catch (failure) {
            const message = friendlyError(failure, t)
            setNotice(message)
            setDetailNotice(message)
            setDetailError(true)
          }
        })
      }

      const marketSources = [
        ['all', t('sourceAll')], ['zhAll', t('sourceZhAll')],
        ['curated', t('sourceCurated')], ['mine', t('sourceMine')],
      ]
      function marketSourceLabel(source) {
        if (source === 'zh' || source === 'skillhub' || source === 'workbuddy') return t('sourceZhAll')
        if (source === 'curated') return t('sourceCurated')
        if (source === 'github' || source === 'catalog' || source === 'skillsmp') return t('sourceMine')
        return String(source || '')
      }
      const visibleMarketRows = marketRows.filter((item) => marketCategory === 'all' || item.categoryKey === marketCategory)
      const metricLabel = (item) => {
        if (item.installs) return `↓ ${item.installs >= 1000000 ? (item.installs / 1000000).toFixed(1) + 'M' : item.installs >= 1000 ? (item.installs / 1000).toFixed(0) + 'k' : item.installs}`
        if (item.stars) return `★ ${item.stars >= 1000 ? (item.stars / 1000).toFixed(0) + 'k' : item.stars}`
        return ''
      }
      const marketSection = h('div', {
        style: { display: 'contents' }, 'data-local-suite-skill-market': '',
      }, [
        h('div', { key: 'search-row', className: 'lsk-search-row' }, [
          h('div', { key: 'search', className: 'lsk-search' }, [
            SearchIcon(),
            h('input', {
              type: 'search', value: marketQuery, placeholder: t('marketSearch'),
              'aria-label': t('marketSearch'),
              onChange: (event) => setMarketQuery(event.target.value),
            }),
          ]),
        ]),
        h('div', { key: 'chips-row', className: 'lsk-chips-row' }, [
          h('div', { key: 'chips', className: 'lsk-chips', role: 'group', 'aria-label': t('source') },
            marketSources.map(([value, label]) => h('button', {
              key: value, type: 'button', className: 'lsk-chip', 'aria-pressed': marketSource === value,
              onClick: () => setMarketSource(value),
            }, label))),
          h('span', { key: 'count', className: 'lsk-subtle' }, `${visibleMarketRows.length} 项`),
        ]),
        h('div', { key: 'cat-row', className: 'lsk-chips-row' }, [
          h('div', { key: 'cats', className: 'lsk-chips', role: 'group', 'aria-label': t('category') || '分类' },
            [['all', t('categoryAll')], ...categories.map((cat) => [cat.key, cat.label])].map(([value, label]) => h('button', {
              key: value, type: 'button', className: 'lsk-chip', 'aria-pressed': marketCategory === value,
              onClick: () => setMarketCategory(value),
            }, label))),
        ]),
        marketErrors.length > 0
          ? h('div', {
            key: 'errors', className: 'lsk-meta',
            style: { color: 'var(--dsw-alias-state-warn-primary)' },
          }, t('marketErrors', { errors: marketErrors.join('；') })) : null,
        marketLoading ? h('div', { key: 'loading', className: 'lsk-empty', role: 'status' }, t('loading')) : null,
        !marketLoading && visibleMarketRows.length === 0
          ? h('div', { key: 'empty', className: 'lsk-empty' }, t('marketEmpty')) : null,
        h('div', { key: 'grid', className: 'lsk-grid' }, visibleMarketRows.map((item) => {
          const key = item.id || `${item.source}|${item.rawUrl}`
          return h('article', { key, className: 'lsk-card', 'data-market-skill': item.name }, [
            h('div', { key: 'head', className: 'lsk-card-head' }, [
              h('div', { key: 'avatar', className: 'lsk-avatar', 'aria-hidden': 'true' }, item.name.slice(0, 1).toUpperCase()),
              h('div', { key: 'title-wrap', className: 'lsk-card-title-wrap' }, [
                h('div', { key: 'title', className: 'lsk-card-title' },
                  h('strong', { title: item.name }, `/${item.name}`)),
                h('div', { key: 'sub', className: 'lsk-card-sub' }, item.sourceLabel || marketSourceLabel(item.source)),
              ]),
              h('button', {
                type: 'button', className: 'lsk-btn lsk-card-action',
                onClick: () => openMarketPreview(item),
              }, t('preview')),
            ]),
            h('div', { key: 'tags', className: 'lsk-card-tags' }, [
              h('span', { key: 'src', className: 'lsk-pill' }, marketSourceLabel(item.source)),
              item.category ? h('span', { key: 'cat', className: 'lsk-pill' }, item.category) : null,
              metricLabel(item) ? h('span', { key: 'metric', className: 'lsk-pill' }, metricLabel(item)) : null,
            ].filter(Boolean)),
            h('p', { key: 'desc', className: 'lsk-card-desc', title: item.description }, item.description || t('noDescription')),
            h('div', { key: 'foot', className: 'lsk-card-foot' }, [
              h('button', {
                type: 'button', className: 'lsk-mini-btn',
                onClick: () => openMarketPreview(item),
              }, t('preview')),
              h('button', {
                type: 'button', className: 'lsk-mini-btn',
                onClick: () => setInstallTarget(item),
              }, t('install')),
            ]),
          ])
        })),
      ])

      return h('div', { className: 'lsk-root', 'data-local-suite-skills-tab': '' }, [
        h('div', { key: 'head', className: 'lsk-head' }, [
          h('div', { key: 'main', className: 'lsk-head-main' }, [
            h('span', { key: 'icon', className: 'lsk-head-icon' }, GridIcon()),
            h('h2', { key: 'title', className: 'lsk-title' }, view === 'market' ? t('marketTitle') : t('title')),
            h('span', { key: 'desc', className: 'lsk-desc' }, view === 'market' ? t('marketDesc') : t('desc')),
          ]),
          h('div', { key: 'actions', className: 'lsk-head-actions' }, [
            view === 'market'
              ? h('button', {
                key: 'back', type: 'button', className: 'lsk-btn',
                onClick: () => setView('installed'),
              }, t('backToSkills')) : null,
            view === 'market'
              ? h('button', {
                key: 'repos', type: 'button', className: 'lsk-btn',
                onClick: () => setRepoModalOpen(true),
              }, t('manageRepos')) : null,
            h(RefreshButton, {
              className: 'lsk-btn', title: t('refresh'), doneTitle: t('refresh'),
              label: t('refresh'), doneLabel: t('refreshed'),
              onClick: () => { setToken((value) => value + 1); setMarketToken((value) => value + 1) },
            }),
            h('div', { key: 'add', className: 'lsk-add-wrap' }, [
              h('button', {
                type: 'button', className: 'lsk-btn lsk-btn-primary lsk-btn-split',
                'aria-expanded': addMenuOpen, 'aria-haspopup': 'menu',
                onClick: () => setAddMenuOpen((value) => !value),
              }, [h('span', null, '+ ' + t('addSkill')), h('span', null, '▾')]),
              addMenuOpen ? h('div', { key: 'menu', className: 'lsk-add-menu', role: 'menu' }, [
                h('button', {
                  type: 'button', className: 'lsk-add-item', role: 'menuitem',
                  onClick: () => {
                    setAddMenuOpen(false)
                    setNewRoot(defaultSkillRoot())
                    setCreateOpen(true)
                  },
                }, [
                  h(SkillMenuIcon, { key: 'icon', kind: 'create' }),
                  h('span', { key: 'text', className: 'lsk-add-text' }, [
                    h('span', { key: 'title', className: 'lsk-add-title' }, t('create')),
                    h('span', { key: 'sub', className: 'lsk-add-sub' }, t('createHint')),
                  ]),
                ]),
                h('button', {
                  type: 'button', className: 'lsk-add-item', role: 'menuitem',
                  onClick: () => { setAddMenuOpen(false); setView('market') },
                }, [
                  h(SkillMenuIcon, { key: 'icon', kind: 'market' }),
                  h('span', { key: 'text', className: 'lsk-add-text' }, [
                    h('span', { key: 'title', className: 'lsk-add-title' }, t('fromMarket')),
                    h('span', { key: 'sub', className: 'lsk-add-sub' }, t('fromMarketHint')),
                  ]),
                ]),
                h('button', {
                  type: 'button', className: 'lsk-add-item', role: 'menuitem',
                  onClick: () => { setAddMenuOpen(false); setRepoModalOpen(true) },
                }, [
                  h(SkillMenuIcon, { key: 'icon', kind: 'repos' }),
                  h('span', { key: 'text', className: 'lsk-add-text' }, [
                    h('span', { key: 'title', className: 'lsk-add-title' }, t('manageRepos')),
                    h('span', { key: 'sub', className: 'lsk-add-sub' }, t('manageReposHint')),
                  ]),
                ]),
              ]) : null,
            ]),
          ]),
        ]),
        view === 'market' ? marketSection : null,
        view === 'installed' ? h('div', { style: { display: 'contents' } }, [
        h('div', { key: 'subnav', className: 'lsk-subnav' }, [
          h('div', { key: 'tabs', className: 'lsk-subnav-tabs', role: 'tablist', 'aria-label': t('stateFilter') },
            filterTabs.map(([value, label]) => h('button', {
              key: value, type: 'button', role: 'tab', className: 'lsk-tab',
              'aria-selected': filter === value,
              onClick: () => { setFilter(value); setPage(1) },
            }, `${label} (${filterCounts[value]})`))),
          lastRefresh
            ? h('span', { key: 'last-refresh', className: 'lsk-subtle' }, t('lastRefresh', { time: lastRefresh }))
            : null,
        ]),
        h('div', { key: 'search-row', className: 'lsk-search-row' }, [
          h('div', { key: 'search', className: 'lsk-search' }, [
            SearchIcon(),
            h('input', {
              type: 'search', value: query, placeholder: t('search'), 'aria-label': t('search'),
              onChange: (event) => { setQuery(event.target.value); setPage(1) },
            }),
          ]),
          h('button', {
            key: 'filter-toggle', type: 'button',
            className: 'lsk-btn' + (filtersOpen || advancedActive ? ' is-filter-active' : ''),
            'aria-expanded': filtersOpen, 'aria-controls': 'lsk-advanced-filters',
            onClick: () => setFiltersOpen((value) => !value),
          }, [
            h('span', { key: 'label' }, t('filters')),
            advancedActive ? h('span', { key: 'dot', className: 'lsk-filter-dot', 'aria-hidden': 'true' }, '•') : null,
            h('span', { key: 'chevron', className: 'lsk-chevron', 'aria-hidden': 'true' }, filtersOpen ? '▴' : '▾'),
          ]),
        ]),
        filtersOpen
          ? h('div', { key: 'advanced', id: 'lsk-advanced-filters', className: 'lsk-advanced' }, [
            h('label', { key: 'sort' }, [
              h('span', null, t('sort')),
              h('select', {
                value: sort, 'aria-label': t('sort'),
                onChange: (event) => { setSort(event.target.value); setPage(1) },
              }, [
                ['name', t('nameAsc')], ['nameDesc', t('nameDesc')],
                ['source', t('bySource')], ['scope', t('byScope')],
              ].map(([value, label]) => h('option', { key: value, value }, label))),
            ]),
            h('label', { key: 'show-path' }, [
              h(SuiteSwitch, {
                checked: settings.showPath,
                onChange: (checked) => commitSkillSettings({ showPath: checked }),
              }),
              h('span', null, t('showPath')),
            ]),
            h('label', { key: 'show-source' }, [
              h(SuiteSwitch, {
                checked: settings.showSource,
                onChange: (checked) => commitSkillSettings({ showSource: checked }),
              }),
              h('span', null, t('showSource')),
            ]),
            h('button', { type: 'button', className: 'lsk-btn', onClick: clearFilters }, t('clearFilters')),
          ]) : null,
        h('div', { key: 'chips-row', className: 'lsk-chips-row' }, [
          h('div', { key: 'chips', className: 'lsk-chips', role: 'group', 'aria-label': t('scope') },
            scopeChips.map(([value, label]) => h('button', {
              key: value, type: 'button', className: 'lsk-chip', 'aria-pressed': scopeFilter === value,
              title: scopeChipTitle(value),
              onClick: () => { setScopeFilter(value); setPage(1) },
            }, `${label} (${scopeCounts[value]})`))),
          h('span', { key: 'stats', className: 'lsk-subtle' }, t('stats', stats)),
        ]),
        h('div', { key: 'meta', className: 'lsk-meta' }, [
          currentProject
            ? h('div', { key: 'current-project' }, t('currentProject', { cwd: currentProject.cwd, count: currentProject.count }))
            : null,
          !complete ? h('div', { key: 'incomplete' }, t('incomplete')) : null,
        ]),
        loading ? h('div', {
          key: 'loading', role: 'status', 'aria-busy': 'true', className: 'lsk-empty',
        }, t('loading')) : null,
        error ? h('div', { key: 'error', role: 'alert', className: 'lsk-empty',
          style: { color: 'var(--dsw-alias-state-error-primary)' },
        }, error) : null,
        !loading && rows.length === 0
          ? h('div', { key: 'empty', className: 'lsk-empty' }, [
            h('span', null, t('empty')),
            h('button', { type: 'button', className: 'lsk-btn', onClick: clearFilters }, t('clearFilters')),
          ]) : null,
        h('div', { key: 'grid', className: 'lsk-grid' }, rows.map((skill) => {
          const meta = skillMeta(settings, skill)
          const key = skillMetaKey(skill)
          const more = expanded.has(key)
          const scopeText = skill.current
            ? `${t('projectBadge')} · ${t('currentBadge')}`
            : skill.scope === 'project' ? t('projectBadge') : t('globalBadge')
          const toggleMore = () => setExpanded((current) => {
            const next = new Set(current)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            return next
          })
          return h('article', { key, className: 'lsk-card', 'data-skill-name': skill.name }, [
            h('div', { key: 'head', className: 'lsk-card-head' }, [
              h('div', {
                key: 'avatar', className: 'lsk-avatar' + (skill.scope === 'project' ? ' is-project' : ''),
                'aria-hidden': 'true',
              }, skill.name.slice(0, 1).toUpperCase()),
              h('div', { key: 'title-wrap', className: 'lsk-card-title-wrap' }, [
                h('div', { key: 'title', className: 'lsk-card-title' }, [
                  h('strong', { title: skill.name }, `/${skill.name}`),
                  meta.favorite ? h('span', { key: 'favorite', className: 'lsk-star', title: t('favorites') }, '★') : null,
                ]),
                h('div', { key: 'sub', className: 'lsk-card-sub' },
                  settings.showSource ? (skill.sourceLabel || skill.source) : scopeText),
              ]),
              h('button', {
                key: 'detail', type: 'button', className: 'lsk-btn lsk-card-action',
                onClick: () => openDetail(skill),
              }, t('detail')),
            ]),
            h('div', { key: 'tags', className: 'lsk-card-tags' }, [
              h('span', { key: 'scope', className: 'lsk-pill' + (skill.current ? ' lsk-pill-current' : '') }, scopeText),
              skill.modelInvocable ? h('span', { key: 'model', className: 'lsk-pill' }, t('modelBadge')) : null,
              skill.userInvocable
                ? h('span', { key: 'user', className: 'lsk-pill' }, t(skill.modelInvocable ? 'userBadge' : 'userOnlyBadge'))
                : null,
              settings.showSource ? h('span', { key: 'src', className: 'lsk-pill' }, skill.sourceLabel || skill.source) : null,
              Array.isArray(skill.issues) && skill.issues.length > 0
                ? h('span', { key: 'issue', className: 'lsk-pill lsk-pill-warn' }, t('issue')) : null,
              duplicateNames.has(skill.name)
                ? h('span', { key: 'duplicate', className: 'lsk-pill lsk-pill-warn' }, t('duplicateName')) : null,
              ...(meta.tags || []).map((tag) => h('span', { key: 'tag-' + tag, className: 'lsk-pill' }, `#${tag}`)),
            ].filter(Boolean)),
            h('p', { key: 'desc', className: 'lsk-card-desc', title: skill.description }, skill.description),
            (settings.showPath || skill.scope === 'project') && skill.path
              ? h('div', {
                key: 'path',
                className: 'lsk-card-path' + (skill.scope === 'project' ? ' is-project' : ''),
                title: skill.path,
              }, skill.path)
              : null,
            meta.note ? h('div', { key: 'note', className: 'lsk-card-note' }, meta.note) : null,
            h('div', { key: 'foot', className: 'lsk-card-foot' }, [
              skill.editable !== false && skill.path
                ? h('button', {
                  key: 'model-toggle', type: 'button', className: 'lsk-mini-btn',
                  onClick: () => toggle(skill, 'modelInvocable', !skill.modelInvocable),
                }, skill.modelInvocable ? t('disableModel') : t('enableModel')) : null,
              skill.editable !== false && skill.path
                ? h('button', {
                  key: 'user-toggle', type: 'button', className: 'lsk-mini-btn',
                  onClick: () => toggle(skill, 'userInvocable', !skill.userInvocable),
                }, skill.userInvocable ? t('disableUser') : t('enableUser')) : null,
              h('button', {
                key: 'more', type: 'button', className: 'lsk-mini-btn', 'aria-expanded': more,
                onClick: toggleMore,
              }, t('more') + (more ? ' ▴' : ' ▾')),
              more ? h('div', { key: 'more-actions', className: 'lsk-more-actions' }, [
                h('button', {
                  type: 'button', className: 'lsk-mini-btn',
                  onClick: () => updateSkillMeta(skill, { favorite: meta.favorite !== true }),
                }, meta.favorite ? t('unfavorite') : t('favorite')),
                skill.path && ctx.sidebarRight
                  ? h('button', {
                    type: 'button', className: 'lsk-mini-btn',
                    onClick: () => ctx.sidebarRight.openTab('local-suite-folder', {
                      params: { path: directoryOf(skill.path), title: skill.name },
                    }),
                  }, t('openDir')) : null,
                h('button', {
                  type: 'button', className: 'lsk-mini-btn',
                  onClick: () => void copyText(skill.name, t).then(setNotice),
                }, t('copyName')),
                skill.path
                  ? h('button', {
                    type: 'button', className: 'lsk-mini-btn',
                    onClick: () => void copyText(skill.path, t).then(setNotice),
                  }, t('copyPath')) : null,
                skill.editable !== false && skill.path
                  ? h('button', { type: 'button', className: 'lsk-mini-btn', onClick: () => askDelete(skill) }, t('delete')) : null,
              ]) : null,
            ].filter(Boolean)),
          ])
        })),
        pages > 1 ? h('div', { key: 'pager', className: 'lsk-pager' }, [
          h('button', { type: 'button', className: 'lsk-btn', disabled: currentPage <= 1, onClick: () => setPage(currentPage - 1) }, t('prev')),
          h('span', null, t('page', { page: currentPage, pages })),
          h('button', { type: 'button', className: 'lsk-btn', disabled: currentPage >= pages, onClick: () => setPage(currentPage + 1) }, t('next')),
        ]) : null,
        ]) : null,
        notice || restore
          ? h('div', {
            key: 'notice', role: 'status',
            style: {
              position: 'fixed', right: 16, bottom: 16, zIndex: 2147483006,
              display: 'flex', alignItems: 'center', gap: 10, maxWidth: 'min(520px, calc(100vw - 32px))',
              fontSize: 12, padding: '8px 10px', borderRadius: 'var(--dsw-radius-xs)',
              border: '1px solid var(--dsw-alias-border-l2)',
              background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
              boxShadow: 'var(--dsw-elevation-prominent)',
            },
          }, [
            h('span', null, notice),
            restore
              ? h('button', {
                type: 'button', style: buttonStyle(false), onClick: restoreBackup,
              }, t('restore')) : null,
          ]) : null,
        detail
          ? h(Modal, {
            key: 'detail', title: `/${detail.skill.name}`, wide: true, onClose: closeDetail, closeLabel: t('close'),
          }, [
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } }, [
              detailNotice
                ? h('div', {
                  role: detailError ? 'alert' : 'status',
                  style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
                }, detailNotice) : null,
              h('label', { style: { fontSize: 12 } }, [
                h('span', null, t('tags')),
                h('input', {
                  type: 'text', value: detail.tags, style: fieldStyle,
                  onChange: (event) => setDetail({ ...detail, tags: event.target.value }),
                }),
              ]),
              h('label', { style: { fontSize: 12 } }, [
                h('span', null, t('note')),
                h('textarea', {
                  value: detail.note, rows: 2, style: fieldStyle,
                  onChange: (event) => setDetail({ ...detail, note: event.target.value }),
                }),
              ]),
              h('label', { style: { fontSize: 12 } }, [
                h('span', null, t('body')),
                h('textarea', {
                  value: detail.content, rows: 14, spellCheck: false, readOnly: detail.skill.editable === false,
                  'aria-readonly': detail.skill.editable === false,
                  style: {
                    ...fieldStyle, fontFamily: 'var(--dsw-font-family-monospace, monospace)', lineHeight: 1.5,
                    opacity: detail.skill.editable === false ? 0.75 : 1,
                  },
                  onChange: (event) => setDetail({ ...detail, content: event.target.value }),
                }),
              ]),
              h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
                h('button', {
                  type: 'button', style: buttonStyle(false), disabled: busy,
                  onClick: saveMeta,
                }, t('saveMeta')),
                h('button', {
                  type: 'button', style: buttonStyle(true), disabled: busy || detail.skill.editable === false,
                  onClick: saveDetail,
                }, t('save')),
              ]),
            ]),
          ]) : null,
        createOpen
          ? h(Modal, {
            key: 'create', title: t('create'), onClose: () => setCreateOpen(false), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } }, [
            h('label', { style: { fontSize: 12 } }, [
              h('span', null, t('root')),
              h('select', {
                value: newRoot, style: fieldStyle, 'aria-label': t('root'),
                onChange: (event) => setNewRoot(event.target.value),
              }, writableRoots().length === 0
                ? [h('option', { key: 'none', value: '' }, t('noEditableRoot'))]
                : writableRoots().map((root) => h('option', { key: root, value: root }, rootLabel(root)))),
            ]),
            h('label', { style: { fontSize: 12 } }, [
              h('span', null, t('newName')),
              h('input', { type: 'text', value: newName, style: fieldStyle, onChange: (event) => setNewName(event.target.value) }),
            ]),
            h('label', { style: { fontSize: 12 } }, [
              h('span', null, t('newDesc')),
              h('input', { type: 'text', value: newDesc, style: fieldStyle, onChange: (event) => setNewDesc(event.target.value) }),
            ]),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
              h('button', { type: 'button', style: buttonStyle(false), onClick: () => setCreateOpen(false) }, t('cancel')),
              h('button', {
                type: 'button', style: buttonStyle(true),
                disabled: busy || newName.trim() === '' || writableRoots().length === 0,
                onClick: createSkill,
              }, t('confirm')),
            ]),
          ])) : null,
        deleteTarget
          ? h(Modal, {
            key: 'delete', title: t('delete'), onClose: () => setDeleteTarget(null), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
            h('div', { style: { fontSize: 13, lineHeight: 1.6 } },
              t('deleteAskSafe', { name: deleteTarget.name })),
            h('div', { style: { fontSize: 11, opacity: 0.75, overflowWrap: 'anywhere' } }, deleteTarget.path),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
              h('button', { type: 'button', style: buttonStyle(false), onClick: () => setDeleteTarget(null) }, t('cancel')),
              h('button', {
                type: 'button', style: buttonStyle(true), disabled: busy, 'data-autofocus': '', onClick: confirmDelete,
              }, t('delete')),
            ]),
          ])) : null,
        repoModalOpen
          ? h(Modal, {
            key: 'repos', title: t('manageRepos'), wide: true,
            onClose: () => setRepoModalOpen(false), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } }, [
            h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 } }, t('repoManageDesc')),
            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, [
              h('select', {
                value: repoType, 'aria-label': t('source'), style: { ...fieldStyle, width: 140 },
                onChange: (event) => setRepoType(event.target.value),
              }, [
                ['github', t('sourceGithub')], ['catalog', t('sourceCatalog')],
              ].map(([value, label]) => h('option', { key: value, value }, label))),
              h('input', {
                type: 'text', value: repoInput, placeholder: t('repoPlaceholder'),
                style: { ...fieldStyle, flex: '1 1 240px' },
                onChange: (event) => setRepoInput(event.target.value),
                onKeyDown: (event) => { if (event.key === 'Enter') addRepository() },
              }),
              h('button', { type: 'button', style: buttonStyle(true), onClick: addRepository }, t('repoAdd')),
            ]),
            presets.length > 0
              ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } }, [
                h('div', { style: { fontSize: 12, fontWeight: 600 } }, t('presetRepos')),
                h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t('presetHint')),
                h('div', { className: 'lsk-preset-grid' }, presets.map((preset) => {
                  const added = repoList.some((item) => item.type === 'github' && item.value === preset.repo)
                  return h('button', {
                    key: preset.repo, type: 'button', className: 'lsk-preset',
                    disabled: added, title: preset.description,
                    onClick: () => saveRepos([...repoList, { type: 'github', value: preset.repo }], skillsmpKey),
                  }, [
                    h('span', null, preset.label || preset.repo),
                    h('span', { className: 'lsk-preset-meta' },
                      added ? t('presetAdded') : (preset.stars ? `★ ${(preset.stars / 1000).toFixed(0)}k` : preset.repo)),
                  ])
                })),
              ]) : null,
            repoList.length === 0
              ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' } }, t('repoListEmpty'))
              : h('div', null, repoList.map((item) => h('div', { key: item.type + ':' + item.value, className: 'lsk-repo-row' }, [
                h('span', null, `${item.type === 'github' ? t('sourceGithub') : t('sourceCatalog')} · ${item.value}`),
                h('button', {
                  type: 'button', className: 'lsk-mini-btn',
                  onClick: () => saveRepos(repoList.filter((entry) => entry !== item), skillsmpKey),
                }, t('repoRemove')),
              ]))),
            h('label', { style: { fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 } }, [
              h('span', null, t('skillsmpKey')),
              h('input', {
                type: 'password', value: skillsmpKey, autoComplete: 'off', style: fieldStyle,
                onChange: (event) => setSkillsmpKey(event.target.value),
                onBlur: () => saveRepos(repoList, skillsmpKey, githubToken),
                onKeyDown: (event) => { if (event.key === 'Enter') saveRepos(repoList, skillsmpKey, githubToken) },
              }),
            ]),
            h('label', { style: { fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 } }, [
              h('span', null, t('githubToken')),
              h('input', {
                type: 'password', value: githubToken, autoComplete: 'off', style: fieldStyle,
                onChange: (event) => setGithubToken(event.target.value),
                onBlur: () => saveRepos(repoList, skillsmpKey, githubToken),
                onKeyDown: (event) => { if (event.key === 'Enter') saveRepos(repoList, skillsmpKey, githubToken) },
              }),
            ]),
          ])) : null,
        marketPreview
          ? h(Modal, {
            key: 'preview', title: t('previewTitle'), wide: true,
            onClose: () => setMarketPreview(null), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
            h('div', { style: { fontSize: 14, fontWeight: 600 } }, `/${marketPreview.name || marketPreview.rawUrl}`),
            marketPreview.description
              ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, marketPreview.description)
              : null,
            h('div', { style: { fontSize: 11, opacity: 0.75, overflowWrap: 'anywhere' } }, marketPreview.rawUrl),
            marketPreview.error
              ? h('div', { role: 'alert', style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, marketPreview.error)
              : marketPreview.loading
                ? h('div', { role: 'status', style: { fontSize: 12 } }, t('loading'))
                : h('pre', { className: 'lsk-code' }, marketPreview.content),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
              h('button', { type: 'button', style: buttonStyle(false), onClick: () => setMarketPreview(null) }, t('cancel')),
              h('button', {
                type: 'button', style: buttonStyle(true),
                disabled: busy || marketPreview.loading || Boolean(marketPreview.error),
                onClick: () => setInstallTarget(marketPreview),
              }, t('install')),
            ]),
          ])) : null,
        installTarget
          ? h(Modal, {
            key: 'install', title: t('install'),
            onClose: () => setInstallTarget(null), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
            h('div', { style: { fontSize: 13, lineHeight: 1.6 } },
              t('installAsk', { name: installTarget.name, source: installTarget.sourceLabel || installTarget.rawUrl })),
            h('div', { style: { fontSize: 11, opacity: 0.75, overflowWrap: 'anywhere' } }, installTarget.rawUrl),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
              h('button', { type: 'button', style: buttonStyle(false), onClick: () => setInstallTarget(null) }, t('cancel')),
              h('button', {
                type: 'button', style: buttonStyle(true), disabled: busy, 'data-autofocus': '',
                onClick: confirmInstall,
              }, t('install')),
            ]),
          ])) : null,
      ])
    }

    function SkillToggle(props) {
      return h('label', {
        style: {
          display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0',
          borderBottom: '1px solid var(--dsw-alias-border-l1)', cursor: 'pointer',
        },
      }, [
        h(SuiteSwitch, {
          setting: props.setting, checked: props.checked,
          onChange: props.onChange,
        }),
        h('span', { style: { display: 'flex', flexDirection: 'column', gap: 2 } }, [
          h('span', { style: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' } }, props.label),
          h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, props.hint),
        ]),
      ])
    }

    function SkillSettings(props) {
      const { t } = props
      const settings = useSkillSettings()
      const select = (setting, label, value, options, onChange) => h('label', {
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      }, [
        h('span', { style: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' } }, label),
        h('select', {
          'data-setting': setting, value: String(value), 'aria-label': label, style: { ...fieldStyle, width: 160 },
          onChange: (event) => onChange(event.target.value),
        }, options.map((option) => h('option', { key: option.value, value: String(option.value) }, option.label))),
      ])
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720, fontFamily: 'var(--dsw-font-family)' },
        'data-local-suite-skills-settings': '',
      }, [
        h('div', {
          style: { fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)', paddingBottom: 8 },
        }, t('settingsDesc')),
        h(SkillToggle, {
          setting: 'tabEnabled', label: t('tabEnabled'), hint: t('tabEnabledHint'),
          checked: settings.tabEnabled,
          onChange: (value) => commitSkillSettings({ tabEnabled: value }),
        }),
        select('pageSize', t('pageSize'), settings.pageSize,
          [10, 20, 50, 100, 200].map((value) => ({ value, label: String(value) })),
          (value) => commitSkillSettings({ pageSize: Number(value) })),
        select('defaultFilter', t('defaultFilter'), settings.defaultFilter,
          [['all', t('all')], ['favorites', t('favorites')], ['model', t('model')], ['user', t('user')], ['userOnly', t('userOnly')], ['disabled', t('disabled')]]
            .map(([value, label]) => ({ value, label })),
          (value) => commitSkillSettings({ defaultFilter: value })),
        select('defaultScope', t('defaultScope'), settings.defaultScope,
          [['all', t('scopeAll')], ['project', t('scopeProject')], ['global', t('scopeGlobal')]]
            .map(([value, label]) => ({ value, label })),
          (value) => commitSkillSettings({ defaultScope: value })),
        select('defaultSort', t('defaultSort'), settings.defaultSort,
          [['name', t('nameAsc')], ['nameDesc', t('nameDesc')], ['source', t('bySource')], ['scope', t('byScope')]]
            .map(([value, label]) => ({ value, label })),
          (value) => commitSkillSettings({ defaultSort: value })),
        h(SkillToggle, {
          setting: 'showPath', label: t('showPath'), hint: t('showPath'), checked: settings.showPath,
          onChange: (value) => commitSkillSettings({ showPath: value }),
        }),
        h(SkillToggle, {
          setting: 'showSource', label: t('showSource'), hint: t('showSource'), checked: settings.showSource,
          onChange: (value) => commitSkillSettings({ showSource: value }),
        }),
        h(SkillToggle, {
          setting: 'confirmDanger', label: t('confirmDanger'), hint: t('confirmDanger'), checked: settings.confirmDanger,
          onChange: (value) => commitSkillSettings({ confirmDanger: value }),
        }),
        h(SkillToggle, {
          setting: 'autoRefresh', label: t('autoRefresh'), hint: t('autoRefresh'), checked: settings.autoRefresh,
          onChange: (value) => commitSkillSettings({ autoRefresh: value }),
        }),
        select('refreshSeconds', t('refreshSeconds'), settings.refreshSeconds,
          [5, 15, 30, 60, 300].map((value) => ({ value, label: String(value) })),
          (value) => commitSkillSettings({ refreshSeconds: Number(value) })),
        h(SkillToggle, {
          setting: 'includeNoPath', label: t('includeNoPath'), hint: t('includeNoPath'), checked: settings.includeNoPath,
          onChange: (value) => commitSkillSettings({ includeNoPath: value }),
        }),
        h('div', { style: { display: 'flex', justifyContent: 'flex-end', paddingTop: 10 } },
          h('button', {
            type: 'button', style: buttonStyle(false),
            onClick: () => commitSkillSettings({ ...SKILL_DEFAULTS, meta: getSkillSettings().meta }),
          }, t('reset'))),
      ])
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight'],
      apply(ctx) {
        ctx.effect(() => {
          const disposers = []
          try {
            disposers.push(ctx.locale.register(NS, dictionaries))
          } catch (error) {
            if (!/already has locale/.test(String(error))) throw error
          }
          return () => { for (const dispose of disposers) dispose() }
        }, 'skills: dictionaries')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.id = SKILLS_STYLE_ID
          style.textContent = SKILLS_CSS
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'skills: styles')
        const t = ctx.locale.bind(NS)
        const render = () => h(SkillsTab, { t, ctx })

        let disposeTab = null
        const syncTab = () => {
          const enabled = getSkillSettings().tabEnabled
          if (enabled && disposeTab === null) {
            disposeTab = ctx.slots.inject('plugins.tab', () => ctx.slots.register(
              { name: 'plugins.tab', id: 'local-suite-skills', order: 2, label: () => t('tab'), locale: NS },
              render,
            ))
          } else if (!enabled && disposeTab !== null) {
            const dispose = disposeTab
            disposeTab = null
            dispose()
          }
        }
        ctx.effect(() => {
          syncTab()
          const unsubscribe = subscribeSkillSettings(syncTab)
          return () => {
            unsubscribe()
            if (disposeTab !== null) disposeTab()
          }
        }, 'skills: plugins tab')

        if (suite && typeof suite.registerSettingsTab === 'function') {
          const disposeSettingsTab = suite.registerSettingsTab({
            id: 'skills',
            order: 30,
            label: () => t('settingsNav'),
            render: (props) => h(SkillSettings, { ...props, t }),
          })
          ctx.effect(() => disposeSettingsTab, 'skills: settings tab')
        }
      },
    }
    }
    features.push(['skills-manager', make_skills])

    return {
      // Each feature is mounted as its own Cordis plugin, so the `inject` the
      // feature factory declares is honored per feature. A missing optional
      // service (for example remote.commands or uiSession for session-move)
      // parks only that feature; the others keep working. The bundle itself
      // declares no shared dependencies: each child waits for its own.
      inject: [],
      apply(ctx) {
        const byId = new Map(features)
        const gated = {
          'sidebar-tidy': 'visibility',
          'entry-menu': 'visibility',
          'conversation-tabs': 'conversationTabs',
          'file-editor': 'fileEditor',
          'skills-manager': 'skills',
        }
        const forks = new Map()
        const syncGated = (id, key) => {
          const enabled = getSuiteSwitch(key)
          const active = forks.get(id)
          if (enabled && active === undefined) {
            const make = byId.get(id)
            if (make === undefined) return
            try {
              forks.set(id, ctx.plugin(make(require, suite)))
            } catch (error) {
              console.error('[dsh-local-suite] feature failed: ' + id, error)
            }
          } else if (!enabled && active !== undefined) {
            forks.delete(id)
            Promise.resolve(active).then((fork) => {
              try { fork?.dispose?.() } catch {}
            }).catch(() => {})
          }
        }
        switchSyncHook = () => {
          for (const [id, key] of Object.entries(gated)) syncGated(id, key)
        }
        const ordered = [
          ...FEATURE_CATALOG.map(item => item.id),
          ...byId.keys(),
        ]
        for (const id of new Set(ordered)) {
          const make = byId.get(id)
          if (make === undefined) continue
          const key = gated[id]
          if (key !== undefined) {
            syncGated(id, key)
            continue
          }
          try {
            const plugin = make(require, suite)
            ctx.plugin(plugin)
          } catch (error) {
            console.error('[dsh-local-suite] feature failed: ' + id, error)
          }
        }
      },
    }
  },
})
