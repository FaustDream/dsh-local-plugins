// dsh-local-suite — core client half (settings hub + shared browser state).
var hubExports = null
window.__ModuleLoader__.load({
  id: 'dsh-local-suite',
  provides: { 'dsh-local-suite-hub': () => hubExports },
  factory(require) {
    // ---- shared integrated settings hub ----
    // The suite grows beyond the sidebar. Every feature contributes one small
    // tab here instead of registering its own top-level Settings entry.
    const suiteReact = require('react')
    // 共享设置注册表：HMR 只重组核心包时，已激活子包仍持有旧 suite 引用，
    // 复用同一份 Map/Set 才能保留全部胶囊与设置分组，避免标签丢失或位置跳动。
    const hubState = globalThis.__DSH_LOCAL_SUITE_SETTINGS_HUB__ || (globalThis.__DSH_LOCAL_SUITE_SETTINGS_HUB__ = {
      tabs: new Map(),
      tabListeners: new Set(),
      tabSnapshot: [],
      sections: new Map(),
      sectionListeners: new Set(),
      sectionSnapshot: [],
    })
    // 固定胶囊顺序：插件激活先后或 order 撞号（如 skills / notify-me 都是 30）
    // 都不再让标签互换位置；未列入的后来标签按 order、id 稳定排在后面。
    const SETTINGS_TAB_ORDER = [
      'general',
      'sidebar',
      'folder-and-file',
      'web-crawler',
      'skills',
      'notify-me',
      'prompt-enhance',
      'rewind',
      'brief-sidebar',
      'billion-context',
      'composer-rainbow',
      'effort-slider',
      'market',
      'about-updated',
    ]
    const settingsTabRank = new Map(SETTINGS_TAB_ORDER.map((id, index) => [id, index]))
    function publishSettingsTabs() {
      hubState.tabSnapshot = [...hubState.tabs.values()].sort((a, b) => {
        const rankA = settingsTabRank.get(a.id)
        const rankB = settingsTabRank.get(b.id)
        if (rankA !== undefined || rankB !== undefined) {
          return (rankA ?? Number.MAX_SAFE_INTEGER) - (rankB ?? Number.MAX_SAFE_INTEGER)
            || String(a.id).localeCompare(String(b.id))
        }
        return (a.order ?? 0) - (b.order ?? 0) || String(a.id).localeCompare(String(b.id))
      })
      for (const listener of [...hubState.tabListeners]) {
        try { listener() } catch {}
      }
    }
    const suite = {
      registerSettingsTab(tab) {
        if (!tab || typeof tab.id !== 'string' || typeof tab.render !== 'function') return () => {}
        const entry = { ...tab }
        hubState.tabs.set(entry.id, entry)
        publishSettingsTabs()
        return () => {
          if (hubState.tabs.get(entry.id) !== entry) return
          hubState.tabs.delete(entry.id)
          publishSettingsTabs()
        }
      },
      subscribeSettingsTabs(listener) {
        hubState.tabListeners.add(listener)
        return () => { hubState.tabListeners.delete(listener) }
      },
      getSettingsTabs() { return hubState.tabSnapshot },
      registerSettingsSection(section) {
        if (!section || typeof section.id !== 'string' || typeof section.render !== 'function') return () => {}
        const entry = { ...section }
        hubState.sections.set(entry.id, entry)
        publishSettingsSections()
        return () => {
          if (hubState.sections.get(entry.id) !== entry) return
          hubState.sections.delete(entry.id)
          publishSettingsSections()
        }
      },
      subscribeSettingsSections(listener) {
        hubState.sectionListeners.add(listener)
        return () => { hubState.sectionListeners.delete(listener) }
      },
      getSettingsSections() { return hubState.sectionSnapshot },
    }
    function publishSettingsSections() {
      hubState.sectionSnapshot = [...hubState.sections.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      for (const listener of [...hubState.sectionListeners]) {
        try { listener() } catch {}
      }
    }
    // 新版本核心加载时立即按固定顺序重排已注册的胶囊。
    publishSettingsTabs()
    publishSettingsSections()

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
      effortSlider: true,
      referenceCollapse: true,
      marketExpand: true,
      archiveManager: true,
      briefSidebar: true,
      billionContext: true,
      promptEnhance: true,
      rewind: true,
      webCrawler: true,
      notifyMe: true,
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

    // Shared @-candidate collapse limit: each feature child plugin reads and
    // updates the same localStorage-backed value without touching profile files.
    const REF_COLLAPSE_KEY = 'dsh-local-suite:reference-collapse:v1'
    const REF_COLLAPSE_DEFAULTS = Object.freeze({ limit: 5 })
    const refCollapseListeners = new Set()
    let refCollapse = { ...REF_COLLAPSE_DEFAULTS }
    try {
      const raw = JSON.parse(window.localStorage.getItem(REF_COLLAPSE_KEY) || 'null')
      if (raw && typeof raw === 'object' && Number.isFinite(raw.limit)) {
        refCollapse = { limit: [0, 3, 5, 8, 10].includes(raw.limit) ? raw.limit : 5 }
      }
    } catch {}
    function getReferenceCollapse() { return refCollapse }
    function setReferenceCollapse(next) {
      const limit = Number(next?.limit)
      refCollapse = { limit: [0, 3, 5, 8, 10].includes(limit) ? limit : REF_COLLAPSE_DEFAULTS.limit }
      try { window.localStorage.setItem(REF_COLLAPSE_KEY, JSON.stringify(refCollapse)) } catch {}
      for (const listener of [...refCollapseListeners]) {
        try { listener() } catch {}
      }
    }
    function subscribeReferenceCollapse(listener) {
      refCollapseListeners.add(listener)
      return () => refCollapseListeners.delete(listener)
    }

    // Focus ring and reduced-motion preference cannot be expressed as inline styles.
    let suiteSwitchCssInjected = false
    function ensureSuiteSwitchCss() {
      if (suiteSwitchCssInjected || typeof document === 'undefined') return
      suiteSwitchCssInjected = true
      const style = document.createElement('style')
      style.dataset.localSuiteSwitch = ''
      style.textContent = [
        '[data-local-suite-switch]:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}',
        '@media (prefers-reduced-motion:reduce){[data-local-suite-switch],[data-local-suite-switch]>span{transition:none}}',
      ].join('')
      document.head.appendChild(style)
    }

    /** Shared pill toggle aligned with DSH's native 36×20 Switch tokens. */
    function SuiteSwitch(props) {
      const h = suiteReact.createElement
      ensureSuiteSwitchCss()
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
          boxSizing: 'border-box', position: 'relative', display: 'inline-flex',
          alignItems: 'center', flexShrink: 0,
          width: 36, height: 20, padding: 2, border: 0, borderRadius: 999,
          background: checked ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l3)',
          cursor: 'pointer', transition: 'background-color .12s ease',
        },
      }, h('span', {
        style: {
          display: 'block', width: 16, height: 16, borderRadius: '50%',
          background: checked
            ? 'var(--dsw-alias-label-primary-foreground)'
            : 'var(--dsw-alias-switch-thumb)',
          transform: checked ? 'translateX(16px)' : 'translateX(0)',
          transition: 'transform .12s ease',
        },
      }))
    }
    // Set by the bundle apply() so the always-mounted settings child plugin can
    // subscribe to switch changes without the wrapper touching ctx.effect.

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

    const ARCHIVE_TOOLS_URL = '/api/local-suite/archive-tools'
    const ARCHIVE_TOOLS_HEADER = 'x-local-suite-settings'

    function GeneralHints() {
      const h = suiteReact.createElement
      const rows = [
        ['visibility', '显隐与更多菜单', '左侧工作区/插件栏/对话标签、右侧边栏选项、以及三个「…」更多菜单的显隐开关，统一在「侧边栏与显隐」标签。'],
        ['conversationTabs', '会话标签页改名与排序', '会话顶部「更多会话视图」→「管理标签页…」可重命名并上下移动标签页，支持「当前会话」与「全局」两种互斥生效范围。'],
        ['folderChat', '添加文件夹到对话', '右键目录（工作区文件树或文件夹面板）→「添加文件夹到对话」，以 @目录/ 引用插入草稿，不发送。'],
        ['workspaceArchives', '当前工作区归档对话', '右键工作区 →「显示当前工作区归档对话」，右侧栏只显示该目录的归档会话，可一键恢复并打开。'],
        ['fileEditor', '文件原生预览与编辑', '右侧打开文件按格式原生渲染（Markdown / CSV / 代码等），工具栏「编辑」进入编辑态并保存。'],
        ['skills', '技能管理与技能市场', '插件页「技能」标签管理本地技能，会话框右下角可多选并自动写入 `/技能名`；「+ 添加技能」接入技能市场。'],
        ['effortSlider', '推理等级滑条', '模型菜单中的 Codex 风格连续滑条：手感、功能与外观可在「推理等级滑条」标签或右键滑条调整。'],
        ['referenceCollapse', '@ 候选折叠', '输入 @ 时按分组只显示前几个候选（默认 5 个），点「展开剩余」看全部；键盘继续向下会自动展开。'],
        ['marketExpand', '批量更新与本地插件维护', '退出 DSH 后批量更新 npm/GitHub 插件（带红绿灯与自动回退）、本地 link 插件快照升级、DSH 本体更新兜底；入口在「插件市场」标签或市场分组标题栏。'],
        ['archiveManager', '归档会话管理（DSH Archive Manager）', '合并自 @michengai/dsh-archive-manager 1.12：归档/恢复/收藏/永久删除会话、闲置批量整理、预览与跨工作区移动、批量记录与按批次恢复；入口在设置「归档会话」页（也可在其设置里开启左侧栏图标）。上游新版动态见「关于和更新」标签。'],
        ['briefSidebar', '会话简报侧栏', '右侧栏「概要」tab：进展（todo / 计划文件）、产物列表与引用（技能 / 记忆 / 搜索 / 回响），；分区开关在「会话简报」标签。'],
        ['billionContext', '上下文压缩（billion-context）', '合并自 billion-context 0.1.219：接管 DSH 原生压缩，按原生窗口百分比触发（默认 87.5%＝400K 下 350K），增长步长调大减少频繁压缩；阈值、百万上下文预设与冲突检查在「上下文压缩」标签。'],
        ['promptEnhance', '提示词增强', '合并自 dsh-prompt-rewriter 1.14.0：输入框右侧鲸鱼尾巴原地改写草稿、规则集切换与下一条提示词预测；沿用你的 magpie / group/workbuddy / workbuddy 规则，设置在「提示词增强」标签。'],
        ['rewind', '会话回溯', '合并自 dsh-rewind-plugin 0.30.2：按消息回退会话并恢复工作区文件检查点，文件快照与自动清理设置在「会话回溯」标签。'],
        ['webCrawler', '网络收藏', '多站点收藏面板：在右侧栏「收藏」页签查看 X 收藏与喜欢、知乎收藏、小黑盒收藏和 GitHub 点星项目，手动同步、搜索与导出 Markdown / CSV / JSON；左侧栏底部入口开关等设置在「本地工具设置 → 网络收藏」标签，右侧栏页签始终可用。关闭本开关立即卸载抓取工具、接口与面板入口。'],
        ['notifyMe', '消息提醒', '合并自 dsh-notify-me 1.28.19：离开页面也能收到「需要你操作」与「后台回复完成」的系统通知、标题标记与提示音，支持审批快捷裁决、Windows 原生弹窗、各会话静音与外部推送；通知设置在「本地工具设置 → 通知提醒」标签。关闭本开关立即卸载提醒监听与界面。'],
      ]
      const switches = suiteReact.useSyncExternalStore(
        subscribeSuiteSwitches, getSuiteSwitches, getSuiteSwitches)
      const [archiveTools, setArchiveTools] = suiteReact.useState(null)
      const [archiveToolsBusy, setArchiveToolsBusy] = suiteReact.useState(false)
      const [archiveToolsError, setArchiveToolsError] = suiteReact.useState(null)
      suiteReact.useEffect(() => {
        let alive = true
        if (typeof fetch !== 'function') {
          setArchiveToolsError('当前环境不支持读取归档对话工具开关')
          return () => { alive = false }
        }
        fetch(ARCHIVE_TOOLS_URL, { credentials: 'same-origin' })
          .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json() })
          .then(value => { if (alive && typeof value?.enabled === 'boolean') setArchiveTools(value.enabled) })
          .catch(e => { if (alive) setArchiveToolsError('读取归档对话工具开关失败：' + (e && e.message ? e.message : String(e))) })
        return () => { alive = false }
      }, [])
      const toggleArchiveTools = (checked) => {
        if (archiveToolsBusy || archiveTools === null) return
        setArchiveToolsBusy(true)
        setArchiveToolsError(null)
        fetch(ARCHIVE_TOOLS_URL, {
          method: 'POST', credentials: 'same-origin',
          headers: { 'content-type': 'application/json', [ARCHIVE_TOOLS_HEADER]: '1' },
          body: JSON.stringify({ enabled: checked }),
        })
          .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json() })
          .then(value => { if (typeof value?.enabled === 'boolean') setArchiveTools(value.enabled) })
          .catch(e => setArchiveToolsError('切换归档对话工具失败：' + (e && e.message ? e.message : String(e))))
          .finally(() => setArchiveToolsBusy(false))
      }
      const archiveToolsRow = h('div', {
        key: 'archive-tools', 'data-suite-archive-tools-row': '',
        style: { padding: '6px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      }, [
        h('div', { key: 'head', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 } }, [
          h('span', { key: 'name', style: { fontSize: 12, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, '归档对话工具（Agent 工具）'),
          h('label', {
            key: 'toggle',
            style: { display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
          }, [
            h(SuiteSwitch, {
              key: 'input', switchKey: 'archiveTools',
              checked: archiveTools === true,
              title: archiveToolsBusy ? '正在切换…' : (archiveToolsError || undefined),
              onChange: toggleArchiveTools,
            }),
          ]),
        ]),
        h('div', { key: 'hint', style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', marginTop: 2 } }, '合并自 Archive Manager 1.12：允许 Agent 用自然语言预览、归档、恢复与查看归档记录（archive_list / archive_sessions / archive_history / archive_restore）。关闭后立即卸载这四个工具并释放上下文，重新开启即恢复，无需重启；设置页的手动归档、收藏与批量记录不受影响。'),
        archiveToolsError
          ? h('div', { key: 'err', role: 'alert', style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-primary)', marginTop: 2 } }, archiveToolsError)
          : null,
      ])
      return [
        h('div', {
          key: 'switches',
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
        ]))),
        archiveToolsRow,
      ]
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
        padding: '5px 6px', border: 0, borderRadius: 'var(--dsw-radius-xs)',
        background: selected ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
        color: selected ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
        cursor: 'pointer', font: 'inherit', fontSize: 12, whiteSpace: 'nowrap',
        width: '100%', boxSizing: 'border-box', overflow: 'hidden',
        textOverflow: 'ellipsis', textAlign: 'center',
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
          'data-local-suite-settings-tabs': '',
          style: {
            display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
            gridAutoRows: '26px', minHeight: 86, maxWidth: 554, gap: 4,
            paddingBottom: 8, borderBottom: '1px solid var(--dsw-alias-border-l1)',
          },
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

    // ---- 关于和更新：上游仿写来源更新提醒 ----
    const UPSTREAM_MONITOR_URL = '/api/local-suite/upstream-updates'
    const UPSTREAM_MONITOR_HEADER = 'x-local-suite-monitor'
    const UPSTREAM_CACHE_KEY = 'dsh-local-suite:upstream-updates-cache:v2'

    function readUpstreamCache() {
      try {
        const raw = JSON.parse(window.localStorage.getItem(UPSTREAM_CACHE_KEY) || 'null')
        return raw && typeof raw === 'object' && Array.isArray(raw.items) ? raw : null
      } catch { return null }
    }

    function formatCheckTime(iso) {
      if (!iso) return '尚未检查'
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return String(iso)
      const pad = n => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    }

    function UpstreamUpdatesSettings() {
      const h = suiteReact.createElement
      const [data, setData] = suiteReact.useState(() => readUpstreamCache() || { phase: 'idle', checking: false, items: [] })
      const [error, setError] = suiteReact.useState(null)
      const [busy, setBusy] = suiteReact.useState(false)
      const [onlyUpdates, setOnlyUpdates] = suiteReact.useState(false)

      const persist = (next) => {
        if (!next || !Array.isArray(next.items)) return
        try { window.localStorage.setItem(UPSTREAM_CACHE_KEY, JSON.stringify(next)) } catch {}
        setData(next)
      }

      const runCheck = async () => {
        setBusy(true)
        setError(null)
        try {
          const res = await fetch(UPSTREAM_MONITOR_URL, {
            method: 'POST', credentials: 'same-origin',
            headers: { 'content-type': 'application/json', [UPSTREAM_MONITOR_HEADER]: '1' },
            body: '{}',
          })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          persist(await res.json())
        } catch (e) {
          setError(`检查更新失败：${e && e.message ? e.message : String(e)}`)
        } finally {
          setBusy(false)
        }
      }

      const refreshStatus = async (autoStartIfIdle) => {
        try {
          const res = await fetch(UPSTREAM_MONITOR_URL, { credentials: 'same-origin' })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const next = await res.json()
          if (autoStartIfIdle && next.phase === 'idle' && (!next.items || next.items.length === 0)) {
            void runCheck()
            return
          }
          if (!next.checking || (next.items && next.items.length > 0)) persist(next)
        } catch (e) {
          setError(`读取更新状态失败：${e && e.message ? e.message : String(e)}`)
        }
      }

      suiteReact.useEffect(() => {
        let alive = true
        void refreshStatus(true)
        const timer = window.setInterval(() => {
          if (alive) void refreshStatus(false)
        }, 15000)
        return () => { alive = false; window.clearInterval(timer) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      const items = Array.isArray(data.items) ? data.items : []
      const mergedItems = items.filter(i => i.kind === 'merged')
      const referenceItems = items.filter(i => i.kind === 'reference')
      const updateItems = mergedItems.filter(i => i.hasUpdate === true)
      const statusRank = (item) => item.hasUpdate === true ? 0 : item.status === 'error' ? 1 : 2
      const sortedMerged = [...mergedItems]
        .filter(i => !onlyUpdates || i.hasUpdate === true)
        .sort((a, b) => statusRank(a) - statusRank(b) || String(a.label).localeCompare(String(b.label), 'zh-Hans-CN'))

      const btnStyle = (primary) => ({
        padding: '4px 12px', font: 'inherit', fontSize: 12, cursor: busy ? 'wait' : 'pointer',
        fontWeight: primary ? 600 : 400, borderRadius: 'var(--dsw-radius-xs)',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: primary ? 'var(--dsw-alias-button-info-fill)' : 'var(--dsw-alias-bg-base)',
        color: primary ? 'var(--dsw-alias-bg-base)' : 'var(--dsw-alias-label-primary)',
        opacity: busy ? 0.75 : 1,
      })
      const linkStyle = { color: 'var(--dsw-alias-brand-primary)', fontSize: 12, textDecoration: 'none', whiteSpace: 'nowrap' }
      const versionText = (item) => item.baselineVersion
        ? `我们合入 v${item.baselineVersion} → 上游最新 ${item.latestVersion ? 'v' + String(item.latestVersion).replace(/^v/i, '') : '未知'}`
        : `上游最新 ${item.latestVersion ? 'v' + String(item.latestVersion).replace(/^v/i, '') : '未知'}`

      const renderRow = (item) => {
        const badge = item.hasUpdate === true
          ? { text: '有更新', fg: 'var(--dsw-alias-brand-primary)', bg: 'var(--dsw-alias-interactive-bg-hover)' }
          : item.status === 'current'
            ? { text: '已是最新', fg: 'var(--dsw-alias-label-secondary)', bg: 'var(--dsw-alias-bg-layer-2)' }
            : item.status === 'error'
              ? { text: '检查失败', fg: 'var(--dsw-alias-label-primary)', bg: 'var(--dsw-alias-bg-layer-2)' }
              : { text: '上游最新版', fg: 'var(--dsw-alias-label-secondary)', bg: 'var(--dsw-alias-bg-layer-2)' }
        return h('div', {
          key: item.id, 'data-upstream-item': item.id, 'data-has-update': item.hasUpdate === true ? 'true' : 'false',
          style: {
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
            padding: '12px 16px', borderRadius: 'var(--dsw-radius-md)', background: 'var(--dsw-alias-bg-base)',
            border: `1px solid ${item.hasUpdate === true ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l1)'}`,
          },
        }, [
          h('div', { key: 'main', style: { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 } }, [
            h('div', { key: 'title', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 } }, [
              h('span', { key: 'name', style: { fontSize: 13, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, item.label),
              h('span', {
                key: 'badge', 'data-status-badge': badge.text,
                style: { padding: '2px 8px', borderRadius: 'var(--dsw-radius-xs)', fontSize: 11, fontWeight: 600, color: badge.fg, background: badge.bg },
              }, badge.text),
            ]),
            h('div', { key: 'meta', style: { fontSize: 12, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)' } },
              `${item.npm || item.repo} · 对应位置：${item.mergedInto}`),
            item.error
              ? h('div', { key: 'err', style: { fontSize: 12, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)' } }, `提示：${item.error}`)
              : null,
          ]),
          h('div', { key: 'side', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 } }, [
            h('span', { key: 'ver', style: { fontSize: 12, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums' } }, versionText(item)),
            h('a', { key: 'releases', href: `${item.repoUrl}/releases`, target: '_blank', rel: 'noopener noreferrer', style: linkStyle },
              item.baselineVersion ? '去上游看新版 ↗' : '打开仓库 ↗'),
          ]),
        ])
      }

      return h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 860 },
        'data-local-suite-upstream-updates': '',
      }, [
        h('div', {
          key: 'intro',
          style: {
            padding: 16, borderRadius: 'var(--dsw-radius-md)',
            border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
            fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)',
          },
        }, [
          h('div', { key: 'p1', style: { color: 'var(--dsw-alias-label-primary)', fontWeight: 600, fontSize: 13, marginBottom: 8 } }, '上游插件更新提醒'),
          h('div', { key: 'p2' }, '这里列出我们仿写并合并进来的上游插件，只对照「我们合入的版本」与「上游最新版本」，不展开更新日志。有新版时会置顶标亮提示；看到提示后点右侧链接去上游查看新版功能，再决定是否合并到我们这边。后台每 30 分钟自动检查一次，本页每 15 秒同步一次结果。'),
        ]),
        h('div', { key: 'bar', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 } }, [
          h('div', { key: 'summary', style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums' } }, [
            h('span', { key: 'txt' }, mergedItems.length > 0
              ? `共 ${mergedItems.length} 个合并来源 · ${updateItems.length} 个有更新 · 上次检查 ${formatCheckTime(data.checkedAt)}`
              : '尚未取得检查结果'),
            data.checking ? h('span', { key: 'chk' }, '（后台检查中…）') : null,
          ]),
          h('div', { key: 'btns', style: { display: 'flex', alignItems: 'center', gap: 8 } }, [
            h('button', {
              key: 'filter-all', type: 'button', 'data-upstream-all-filter': '', 'aria-pressed': !onlyUpdates ? 'true' : 'false',
              style: { ...btnStyle(false), fontWeight: !onlyUpdates ? 600 : 400, background: !onlyUpdates ? 'var(--dsw-alias-interactive-bg-hover)' : 'var(--dsw-alias-bg-base)' },
              onClick: () => setOnlyUpdates(false),
            }, `全部（${mergedItems.length}）`),
            h('button', {
              key: 'filter-update', type: 'button', 'data-upstream-only-filter': '', 'aria-pressed': onlyUpdates ? 'true' : 'false',
              style: { ...btnStyle(false), fontWeight: onlyUpdates ? 600 : 400, background: onlyUpdates ? 'var(--dsw-alias-interactive-bg-hover)' : 'var(--dsw-alias-bg-base)' },
              onClick: () => setOnlyUpdates(true),
            }, `只看有更新（${updateItems.length}）`),
            h('button', {
              key: 'refresh', type: 'button', 'data-upstream-check-now': '', disabled: busy,
              style: btnStyle(true), onClick: () => { void runCheck() },
            }, busy || data.checking ? '检查中…' : '立即检查全部'),
          ]),
        ]),
        error ? h('div', { key: 'error', role: 'alert', style: { fontSize: 12, color: 'var(--dsw-alias-label-primary)' } }, error) : null,
        updateItems.length > 0
          ? h('div', {
            key: 'notice', role: 'status', 'data-upstream-update-notice': '',
            style: {
              padding: '8px 16px', borderRadius: 'var(--dsw-radius-md)',
              border: '1px solid var(--dsw-alias-brand-primary)', background: 'var(--dsw-alias-interactive-bg-hover)',
              fontSize: 12, fontWeight: 600, color: 'var(--dsw-alias-label-primary)',
            },
          }, `有更新：${updateItems.map(i => i.label).join('、')}`)
          : null,
        data.phase === 'idle' && mergedItems.length === 0 && !busy && !data.checking
          ? h('div', { key: 'empty-state', style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, '正在准备首次检查，也可直接点右上角「立即检查全部」。')
          : null,
        ...sortedMerged.map(renderRow),
        referenceItems.length
          ? h('details', {
              key: 'refs', 'data-upstream-references': '',
              style: { marginTop: 8, padding: 16, borderRadius: 'var(--dsw-radius-md)', border: '1px solid var(--dsw-alias-border-l1)' },
            }, [
              h('summary', { key: 'sum', style: { cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } },
                `机制参考来源（未内联上游代码，共 ${referenceItems.length} 个）`),
              h('div', { key: 'list', style: { marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 } }, referenceItems.map(renderRow)),
            ])
          : null,
      ])
    }

    function make_integrated_settings(require) {
      return {
        inject: ['slots'],
        apply(ctx) {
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
              ? suiteReact.createElement('span', null, '本地工具：侧边栏、文件夹、技能、网络收藏等功能的集成设置')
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
          const disposeMarketTab = suite.registerSettingsTab({
            id: 'market',
            order: 50,
            label: () => '插件市场',
            render: () => suiteReact.createElement(GroupedSettings, { tab: 'market' }),
          })
          ctx.effect(() => disposeMarketTab, 'integrated-settings: market tab')
          const disposeUpstreamUpdatesTab = suite.registerSettingsTab({
            id: 'about-updated',
            order: 60,
            label: () => '关于和更新',
            render: () => suiteReact.createElement(UpstreamUpdatesSettings),
          })
          ctx.effect(() => disposeUpstreamUpdatesTab, 'integrated-settings: about-updated tab')
        },
      }
    }

    // Shared live-FS watcher (one SSE stream per page) used by files and skills.
  const React = suiteReact
  // --- External filesystem change live client (one shared SSE stream per page) ---
  // Local caps mirror live-fs.js (32 dirs / 32 files / 8 skill roots per owner).
  function liveFsKey(value) {
    let normalized = String(value || '').replace(/\\/g, '/').replace(/\/{2,}/g, '/')
    while (normalized.length > 1 && normalized.endsWith('/')) normalized = normalized.slice(0, -1)
    if (normalized === '') return ''
    const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : ''
    return /Windows/i.test(ua) ? normalized.toLowerCase() : normalized
  }

  let liveFsClientSingleton = null
  function getLiveFsClient() {
    if (liveFsClientSingleton !== null) return liveFsClientSingleton
    const ownerId = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
    const dirMap = new Map()
    const fileMap = new Map()
    const skillSubs = new Set()
    let es = null
    let closeTimer = null
    let syncTimer = null
    let syncDirty = false
    let syncing = false
    let fallbackTimer = null
    let focusTimer = null
    let listenersAttached = false

    function desiredPayload() {
      const dirs = [...dirMap.values()].map(item => item.path).slice(0, 32)
      const files = [...fileMap.values()].map(item => item.path).slice(0, 32)
      const skillSet = new Set()
      for (const sub of skillSubs) for (const root of sub.roots) skillSet.add(root)
      const skillDirs = [...skillSet].slice(0, 8)
      return { owner: ownerId, dirs, files, skillDirs }
    }

    async function runSync() {
      if (syncing) return
      syncing = true
      try {
        while (syncDirty && es !== null) {
          syncDirty = false
          try {
            const response = await fetch('/api/local-suite/fs-watch-sync', {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-local-suite-live': '1' },
              body: JSON.stringify(desiredPayload()),
            })
            // A sync POST that raced the opening GET got 409; retry once once open.
            if (response.status === 409) {
              await new Promise(resolveWait => setTimeout(resolveWait, 120))
              if (es !== null) {
                try {
                  await fetch('/api/local-suite/fs-watch-sync', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json', 'x-local-suite-live': '1' },
                    body: JSON.stringify(desiredPayload()),
                  })
                } catch {}
              }
            }
          } catch {}
        }
      } finally {
        syncing = false
      }
    }

    function scheduleSync(delay = 30) {
      if (es === null) return
      syncDirty = true
      if (syncTimer !== null || syncing) return
      syncTimer = setTimeout(() => {
        syncTimer = null
        void runSync()
      }, delay)
    }

    function notifyCallbacks(callbacks) {
      for (const fn of callbacks) { try { fn() } catch {} }
    }

    function notifyAll() {
      const callbacks = new Set()
      for (const item of dirMap.values()) for (const fn of item.subs) callbacks.add(fn)
      for (const item of fileMap.values()) for (const fn of item.subs) callbacks.add(fn)
      for (const sub of skillSubs) callbacks.add(sub.cb)
      notifyCallbacks(callbacks)
    }

    function onChangeFrame(event) {
      let frame
      try { frame = JSON.parse(event.data) } catch { return }
      if (!frame || typeof frame !== 'object') return
      const callbacks = new Set()
      if (Array.isArray(frame.dirs)) {
        for (const raw of frame.dirs) {
          const item = dirMap.get(liveFsKey(raw))
          if (item !== undefined) for (const fn of item.subs) callbacks.add(fn)
        }
      }
      if (Array.isArray(frame.files)) {
        for (const raw of frame.files) {
          const item = fileMap.get(liveFsKey(raw))
          if (item !== undefined) for (const fn of item.subs) callbacks.add(fn)
        }
      }
      if (frame.skills === true) for (const sub of skillSubs) callbacks.add(sub.cb)
      notifyCallbacks(callbacks)
    }

    function startFallback() {
      if (fallbackTimer !== null) return
      fallbackTimer = setInterval(() => {
        if (es === null || (typeof EventSource !== 'undefined' && es.readyState === EventSource.OPEN)) return
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
        notifyAll()
      }, 15000)
    }

    function stopFallback() {
      if (fallbackTimer !== null) { clearInterval(fallbackTimer); fallbackTimer = null }
    }

    function onFocusRefresh() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      if (focusTimer !== null) clearTimeout(focusTimer)
      focusTimer = setTimeout(() => {
        focusTimer = null
        notifyAll()
        scheduleSync(0)
      }, 400)
    }

    function attachWindowListeners() {
      if (listenersAttached || typeof window === 'undefined' || typeof document === 'undefined') return
      window.addEventListener('focus', onFocusRefresh)
      document.addEventListener('visibilitychange', onFocusRefresh)
      listenersAttached = true
    }

    function detachWindowListeners() {
      if (!listenersAttached || typeof window === 'undefined' || typeof document === 'undefined') return
      window.removeEventListener('focus', onFocusRefresh)
      document.removeEventListener('visibilitychange', onFocusRefresh)
      listenersAttached = false
    }

    function ensureStream() {
      if (closeTimer !== null) { clearTimeout(closeTimer); closeTimer = null }
      if (es !== null) return
      if (typeof window === 'undefined' || typeof window.EventSource !== 'function') return
      const stream = new window.EventSource('/api/local-suite/fs-watch?owner=' + encodeURIComponent(ownerId))
      es = stream
      attachWindowListeners()
      stream.onopen = () => {
        stopFallback()
        scheduleSync(0)
      }
      stream.addEventListener('ready', () => { scheduleSync(0) })
      stream.addEventListener('change', onChangeFrame)
      stream.addEventListener('resync', notifyAll)
      stream.onerror = () => { startFallback() }
      if (stream.readyState !== 1) startFallback()
    }

    function releaseIfIdle() {
      if (dirMap.size > 0 || fileMap.size > 0 || skillSubs.size > 0) return
      if (es === null || closeTimer !== null) return
      closeTimer = setTimeout(() => {
        closeTimer = null
        if (dirMap.size > 0 || fileMap.size > 0 || skillSubs.size > 0 || es === null) return
        const closing = es
        es = null
        try { closing.close() } catch {}
        if (syncTimer !== null) { clearTimeout(syncTimer); syncTimer = null }
        syncDirty = false
        stopFallback()
        detachWindowListeners()
      }, 200)
    }

    function watchDir(dir, cb) {
      if (typeof window === 'undefined' || typeof window.EventSource !== 'function') return () => {}
      const key = liveFsKey(dir)
      if (key === '') return () => {}
      let item = dirMap.get(key)
      if (item === undefined) {
        if (dirMap.size >= 256) return () => {}
        item = { path: dir, subs: new Set() }
        dirMap.set(key, item)
      }
      item.subs.add(cb)
      ensureStream()
      scheduleSync()
      return () => {
        item.subs.delete(cb)
        if (item.subs.size === 0) dirMap.delete(key)
        releaseIfIdle()
        scheduleSync()
      }
    }

    function watchFile(file, cb) {
      if (typeof window === 'undefined' || typeof window.EventSource !== 'function') return () => {}
      const key = liveFsKey(file)
      if (key === '') return () => {}
      let item = fileMap.get(key)
      if (item === undefined) {
        if (fileMap.size >= 256) return () => {}
        item = { path: file, subs: new Set() }
        fileMap.set(key, item)
      }
      item.subs.add(cb)
      ensureStream()
      scheduleSync()
      return () => {
        item.subs.delete(cb)
        if (item.subs.size === 0) fileMap.delete(key)
        releaseIfIdle()
        scheduleSync()
      }
    }

    function watchSkills(roots, cb) {
      if (typeof window === 'undefined' || typeof window.EventSource !== 'function') return () => {}
      const cleanRoots = roots.filter(r => typeof r === 'string' && r !== '').slice(0, 8)
      const record = { roots: cleanRoots, cb }
      skillSubs.add(record)
      ensureStream()
      scheduleSync()
      return () => {
        skillSubs.delete(record)
        releaseIfIdle()
        scheduleSync()
      }
    }

    return { watchDir, watchFile, watchSkills }
  }

  function useLiveDirWatch(dir, onChange, enabled = true) {
    const cbRef = React.useRef(onChange)
    cbRef.current = onChange
    React.useEffect(() => {
      if (!enabled || typeof dir !== 'string' || dir === '') return undefined
      return getLiveFsClient().watchDir(dir, () => cbRef.current())
    }, [dir, enabled])
  }

  function useLiveFileWatch(filePath, onChange, enabled = true) {
    const cbRef = React.useRef(onChange)
    cbRef.current = onChange
    React.useEffect(() => {
      if (!enabled || typeof filePath !== 'string' || filePath === '') return undefined
      return getLiveFsClient().watchFile(filePath, () => cbRef.current())
    }, [filePath, enabled])
  }

  function useLiveSkillsWatch(roots, onChange, enabled = true) {
    const cbRef = React.useRef(onChange)
    cbRef.current = onChange
    const rootsKey = enabled && Array.isArray(roots) ? roots.slice(0, 8).join('\n') : ''
    React.useEffect(() => {
      if (!enabled || rootsKey === '') return undefined
      return getLiveFsClient().watchSkills(rootsKey.split('\n'), () => cbRef.current())
    }, [rootsKey, enabled])
  }
  suite.liveWatch = { useLiveDirWatch, useLiveFileWatch, useLiveSkillsWatch }

    hubExports = {
      suite,
      suiteReact,
      SuiteSwitch,
      GroupedSettings,
      SettingsTabBoundary,
      SettingsTabBody,
      getSuiteSwitches,
      getSuiteSwitch,
      setSuiteSwitch,
      subscribeSuiteSwitches,
      getDragSettings,
      setDragSettings,
      subscribeDragSettings,
      getReferenceCollapse,
      setReferenceCollapse,
      subscribeReferenceCollapse,
    }
    return {
      inject: [],
      apply(ctx) {
        ctx.plugin(make_integrated_settings(require, suite))
      },
    }
  },
})
