// dsh-local-suite-sidebar — client half (sidebar-tidy, reference-collapse, conversation-tabs, entry-menu, rainbow).
window.__ModuleLoader__.load({
  id: 'dsh-local-suite-sidebar',
  factory(require) {
    const { suite, suiteReact, SuiteSwitch, GroupedSettings, SettingsTabBoundary, SettingsTabBody, getSuiteSwitches, getSuiteSwitch, setSuiteSwitch, subscribeSuiteSwitches, getDragSettings, setDragSettings, subscribeDragSettings, getReferenceCollapse, setReferenceCollapse, subscribeReferenceCollapse } = require('dsh-local-suite-hub')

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
  const HIDE_WORKSPACE_ICON_KEY = 'local-suite.sidebar-tidy.hide-workspace'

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
    showFooter: false,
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
      hiddenWorkspaces: stringList(value.hiddenWorkspaces).filter((label) => !isUtilityLabel(label)),
      // Settings always stays in the native bottom menu; older saves hid it
      // while the top gear existed, so drop that legacy hide on load.
      hiddenBottom: stringList(value.hiddenBottom).filter((label) => label !== '设置'),
      hiddenRightbar: stringList(value.hiddenRightbar),
      pluginOrder: stringList(value.pluginOrder),
      remember: value.remember !== false,
      showFooter: value.showFooter === true,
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

  function isSessionRow(row) {
    if (row.classList.contains('bw-session-row')) return true
    const key = row.getAttribute('data-row-key')
    return typeof key === 'string' && key.startsWith('session:')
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
        if (!isSessionRow(row) && !isOverflowRow(row) && hiddenWorkspaces.has(rowLabel(row))) {
          rules.push('[data-row-key="' + cssEscape(row.getAttribute('data-row-key')) + '"]{display:none!important}')
          hiddenIndent = indent
        }
      }
      // Right-sidebar guide cards and tab chips: stylesheet rules survive React
      // re-renders that would strip inline styles.
      const hiddenRightbar = new Set(state.hiddenRightbar)
      if (hiddenRightbar.size > 0) {
        const isHidden = (item) => hiddenRightbar.has(item.label) || hiddenRightbar.has(item.key)
        const pushRightbarHide = (item) => {
          const selector = '[' + item.attr + '="' + cssEscape(item.key) + '"]'
          rules.push(selector + '{display:none!important}')
          if (item.attr === 'data-sidebar-right-guide-entry') {
            // Each guide button sits inside a fixed-width wrapper (.entryCell,
            // plus optional slot wrappers) that is a direct flex item of the
            // guide column (gap:14px). Hiding only the button leaves an empty
            // flex item that still reserves 14px on both sides; hide the
            // guide's direct child so no blank gap remains.
            rules.push('[data-sidebar-right-guide] > *:has(' + selector + '){display:none!important}')
          } else if (item.attr === 'data-sidebar-right-tab') {
            // The title span sits inside dockkit's tab chip; hide the whole
            // chip so an empty pill with only a close button is not left behind.
            rules.push('[data-dockkit-tab]:has(' + selector + '){display:none!important}')
          }
        }
        for (const item of catalog.rightbar) {
          if (isHidden(item)) pushRightbarHide(item)
        }
        for (const item of rightbarItems()) {
          if (isHidden(item)) pushRightbarHide(item)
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
        if (!isSessionRow(row) && !isOverflowRow(row) && hiddenWorkspaces.has(rowLabel(row))) {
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
      || /^(展开|收起)(?:其余)?\s*\d+\s*个会话$/.test(label)
      || /^(?:Show\s+\d+\s+more\s+sessions?|Show\s+less|Expand\s+(?:\d+\s+more\s+)?sessions?|Collapse\s+sessions?)$/.test(label)
  }

  function isOverflowRow(row) {
    const key = row && typeof row.getAttribute === 'function' ? row.getAttribute('data-row-key') : null
    return typeof key === 'string' && key.startsWith('overflow:')
  }

  /** DSH's "展开其余 N 个会话" raises the group watermark by 5 per click and
   * only sets Infinity when <= 5 sessions remain. Groups with many sessions
   * therefore need dozens of clicks and become effectively unexpandable.
   * Chain the native clicks across React commits so one gesture reveals all,
   * and include archived conversations of that workspace (scoped so other
   * workspaces' archives do not flood the sidebar). */
  function setupSessionExpandAll(ctx) {
    const MAX_STEPS = 600
    const running = new Set()
    let timer = null
    let scopeObserver = null
    let finishTimer = null

    const workspaceView = () => {
      try {
        const entries = ctx?.slots?.entriesOfSlot?.('sidebar.workspaces') || []
        for (const entry of entries) {
          const store = entry.store ?? entry.options?.store
          if (typeof store?.create !== 'function') continue
          const instance = store.create()
          if (typeof instance?.actions?.setArchivedFilter === 'function') return instance
        }
      } catch {}
      return null
    }

    const archivedIdsOfWorkspace = (groupKey, label) => {
      try {
        const snapshot = ctx?.get?.('workspaces')?.list?.getSnapshot?.()
        const items = snapshot?.items || []
        const workspace = items.find((item) => item.workspaceId === groupKey)
          ?? (label !== '' ? items.find((item) => item.title === label) : undefined)
        if (workspace === undefined) return null
        const archived = new Set(snapshot.archivedSessionIds || [])
        return new Set((workspace.sessionIds || []).filter((id) => archived.has(id)))
      } catch { return null }
    }

    const syncArchivedScope = (allowed) => {
      const area = document.querySelector('[data-sidebar-list-area]')
      if (area === null) return
      for (const row of area.querySelectorAll('[data-row-key^="session:"][aria-description]')) {
        const id = row.dataset.rowKey.slice('session:'.length)
        row.toggleAttribute('data-local-suite-archived-hidden', allowed !== null && !allowed.has(id))
      }
    }

    const revealArchived = (groupKey, label) => {
      const view = workspaceView()
      if (view === null) return null
      try { view.actions.setArchivedFilter('show') } catch {}
      const allowed = archivedIdsOfWorkspace(groupKey, label)
      const styleId = 'local-suite-archived-scope-style'
      if (document.getElementById(styleId) === null) {
        const style = document.createElement('style')
        style.id = styleId
        style.textContent = '[data-local-suite-archived-hidden] { display: none !important; }'
        document.head.appendChild(style)
      }
      scopeObserver?.disconnect()
      scopeObserver = null
      scopeObserver = new MutationObserver(() => syncArchivedScope(allowed))
      scopeObserver.observe(document.body, { childList: true, subtree: true })
      syncArchivedScope(allowed)
      return allowed
    }

    const openArchivedTab = (groupKey, label) => {
      if (typeof ctx?.sidebarRight?.openTab !== 'function') return
      try {
        const snapshot = ctx?.get?.('workspaces')?.list?.getSnapshot?.()
        const workspace = (snapshot?.items || []).find((item) => item.workspaceId === groupKey)
        const path = workspace?.path || ''
        const title = label || path.split(/[\\/]/).filter(Boolean).pop() || ''
        if (path === '' && title === '') return
        ctx.sidebarRight.openTab('local-suite-workspace-archives', {
          params: { workspaceId: groupKey, path, title },
        })
      } catch {}
    }

    const onClickCapture = (event) => {
      if (!event.isTrusted) return
      const button = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('button[data-row-key^="overflow:"]') : null
      if (button === null || button.getAttribute('aria-expanded') === 'true') return
      const key = button.getAttribute('data-row-key')
      if (key === null || key === '' || running.has(key)) return
      running.add(key)
      const groupKey = key.slice('overflow:'.length)
      const workspaceRow = groupKey !== ''
        ? scrollport()?.querySelector('[data-row-key="workspace:' + cssEscape(groupKey) + '"]')
        : null
      const label = workspaceRow != null ? rowLabel(workspaceRow) : ''
      const allowed = revealArchived(groupKey, label)
      let steps = 0
      let lastCount = -1
      const selector = 'button[data-row-key="' + cssEscape(key) + '"]'
      const finish = () => {
        running.delete(key)
        if (finishTimer !== null) clearTimeout(finishTimer)
        finishTimer = setTimeout(() => {
          scopeObserver?.disconnect()
          scopeObserver = null
          const area = document.querySelector('[data-sidebar-list-area]')
          const visibleArchived = area === null ? 0
            : area.querySelectorAll('[data-row-key^="session:"][aria-description]:not([data-local-suite-archived-hidden])').length
          if (visibleArchived === 0 && (allowed === null || allowed.size > 0)) openArchivedTab(groupKey, label)
        }, 120)
      }
      const step = () => {
        timer = null
        const current = document.querySelector(selector)
        const scope = current && typeof current.closest === 'function'
          ? current.closest('[class*="groupSection"]') : null
        const host = scope !== null ? scope : scrollport()
        const count = host === null ? 0 : host.querySelectorAll('[data-row-key^="session:"]').length
        if (current === null || current.getAttribute('aria-expanded') === 'true'
          || steps >= MAX_STEPS || (lastCount >= 0 && count === lastCount)) {
          finish()
          return
        }
        lastCount = count
        steps += 1
        current.click()
        timer = setTimeout(step, 16)
      }
      timer = setTimeout(step, 16)
    }
    document.addEventListener('click', onClickCapture, true)
    return () => {
      if (timer !== null) clearTimeout(timer)
      if (finishTimer !== null) clearTimeout(finishTimer)
      scopeObserver?.disconnect()
      timer = null
      finishTimer = null
      scopeObserver = null
      running.clear()
      document.removeEventListener('click', onClickCapture, true)
    }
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
        if (isSessionRow(row) || isOverflowRow(row)) continue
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

  function HideWorkspaceIcon(props) {
    const size = props?.size ?? 16
    return React.createElement('svg', {
      width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': 'true',
    }, [
      React.createElement('path', { key: 'a', d: 'M10.73 5.08a10.74 10.74 0 0 1 11.2 6.57 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.44 2.49' }),
      React.createElement('path', { key: 'b', d: 'M14.08 14.16a3 3 0 0 1-4.24-4.24' }),
      React.createElement('path', { key: 'c', d: 'M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14' }),
      React.createElement('path', { key: 'd', d: 'm2 2 20 20' }),
    ])
  }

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
      props.hint ? React.createElement('div', { key: 'hint', className: 'dst-hint' }, props.hint) : null,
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

  /** Hide one workspace through the native context menu, reusing the same
   * hiddenWorkspaces list as 本地工具设置 → 侧边栏与显隐 → 逐项：工作区. */
  function hideWorkspaceFromMenu(label, menus) {
    const name = String(label ?? '').trim()
    if (name === '' || state.hiddenWorkspaces.includes(name)) return
    toggleHidden('hiddenWorkspaces', name, false)
    if (menus === null || typeof menus !== 'object' || typeof menus.notify !== 'function') return
    try {
      menus.notify('已隐藏工作区「' + name + '」', true, {
        label: '撤销',
        run: () => { toggleHidden('hiddenWorkspaces', name, true) },
        failureLabel: '撤销隐藏失败',
      })
    } catch { /* the workspace is already hidden; a missing toast is harmless */ }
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
        hint: '也可以直接在左侧右键工作区 →「隐藏工作区」，立即收起该工作区及其会话；隐藏后仍保留在这个列表里，可随时重新打开，或用提示条里的「撤销」恢复。',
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
        key: 'footer', checked: current.showFooter, label: '在侧边栏底部显示「工作区 / 插件 / 标签」快捷按钮',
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
              showFooter: false,
            })
          },
        }, '恢复默认（全部显示，快捷按钮关闭，保留底部设置入口）'),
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
    const disposeExpandAll = setupSessionExpandAll(ctx)
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => () => {
        if (observer !== null) observer.disconnect()
        if (interval !== null) clearInterval(interval)
        clearTimeout(timer)
        disposeDrag()
        disposeExpandAll()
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

    safe('workspace hide icon', () => {
      slots.inject('contextMenu.icon', () => slots.register(
        { name: 'contextMenu.icon', key: HIDE_WORKSPACE_ICON_KEY },
        () => React.createElement(HideWorkspaceIcon, { size: 16 }),
      ))
    })

    safe('workspace hide menu', () => {
      ctx.effect(() => ctx.contextMenus.register({
        id: 'local-suite.sidebar-tidy.hide-workspace',
        target: 'workspace',
        order: 150,
        resolve: (target) => {
          const label = String(target?.displayTitle ?? '').trim()
          if (label === '') return []
          return [{
            id: 'hideWorkspace',
            label: '隐藏工作区',
            icon: { key: HIDE_WORKSPACE_ICON_KEY },
            disabled: state.hiddenWorkspaces.includes(label),
            failureLabel: '隐藏工作区失败',
            run: () => { hideWorkspaceFromMenu(label, ctx.contextMenus) },
          }]
        },
      }), 'sidebar-tidy: hide workspace menu')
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
    if (suite && typeof suite === 'object') {
      // Shared bridge for the blank-session tab strip: per-item hidden tabs stay
      // in one place instead of re-reading localStorage in another feature.
      suite.getHiddenConversationTabs = () => state.hiddenTabs
      ctx.effect(() => () => { delete suite.getHiddenConversationTabs }, 'sidebar-tidy: hidden tabs bridge')
    }
  }

    exports.apply = apply
    exports.inject = ['slots', 'locale', 'sidebarRightTabs', 'contextMenus']
  return module.exports
    }

    // ---- feature: reference-collapse ----
    function make_reference_collapse(require, suite) {
      const React = require('react')
      const h = React.createElement
      const { useSyncExternalStore } = React
      const NS = 'dsh-local-suite-reference-collapse'
      const TOGGLE_ATTR = 'data-ls-ref-collapse-toggle'
      const HIDDEN_ATTR = 'data-ls-ref-hidden'
      const SECTION_ATTR = 'data-ls-ref-section'
      const CSS = `
[${HIDDEN_ATTR}="true"] { display: none !important; }
[${TOGGLE_ATTR}] {
  display: block; width: 100%; min-height: 32px; box-sizing: border-box;
  padding: 8px; border: 0; border-radius: var(--dsw-radius-md);
  background: transparent; color: var(--dsw-alias-link);
  font: inherit; font-size: 12px; line-height: 18px; text-align: left;
  cursor: pointer;
}
[${TOGGLE_ATTR}]:hover { background: var(--dsw-alias-interactive-bg-hover); }
[${TOGGLE_ATTR}]:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
`
      const LIMITS = [
        { value: 3, label: '3 项' },
        { value: 5, label: '5 项' },
        { value: 8, label: '8 项' },
        { value: 10, label: '10 项' },
        { value: 0, label: '不折叠' },
      ]

      function useCollapse() {
        return useSyncExternalStore(subscribeReferenceCollapse, getReferenceCollapse, getReferenceCollapse)
      }

      function ReferenceCollapseSettings() {
        const current = useCollapse()
        return h('div', {
          style: { display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 760 },
          'data-local-suite-reference-collapse-settings': '',
        }, [
          h('div', {
            key: 'hint',
            style: { fontSize: 12, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)' },
          }, '输入 @ 后，每个分组（文件与文件夹 / 子智能体 / 对话）默认只显示前几项，点「展开剩余」可查看全部，点「收起」保持折叠（鼠标滑过不会自动展开）；键盘方向键进入折叠项会自动展开。重新输入 @ 会恢复折叠。'),
          h('div', { key: 'row', className: 'dst-row' }, [
            h('div', { key: 'label', className: 'dst-row-label' }, [
              h('span', { key: 't', className: 'dst-row-title' }, '每组显示条数'),
              h('span', { key: 'd', className: 'dst-row-desc' }, '设为「不折叠」即恢复 DSH 原生列表'),
            ]),
            h('div', { key: 'seg', className: 'dst-seg', role: 'group', 'aria-label': '每组显示条数' },
              LIMITS.map(option => h('button', {
                key: option.value,
                type: 'button',
                'aria-pressed': current.limit === option.value ? 'true' : 'false',
                'data-ls-ref-limit': option.value,
                onClick: () => { setReferenceCollapse({ limit: option.value }) },
              }, option.label))),
          ]),
        ])
      }

      function sectionsOf(viewport) {
        const sections = []
        let current = null
        for (const child of Array.from(viewport.children)) {
          if (child.getAttribute('role') === 'presentation' && !child.hasAttribute('data-source')) {
            current = { key: String(child.textContent || '').trim() || '__default__', options: [] }
            sections.push(current)
          } else if (child.getAttribute('role') === 'option') {
            if (current === null) {
              current = { key: '__default__', options: [] }
              sections.push(current)
            }
            current.options.push(child)
          }
        }
        return sections
      }

      function setHidden(option, hide) {
        if (hide) {
          if (option.getAttribute(HIDDEN_ATTR) !== 'true') option.setAttribute(HIDDEN_ATTR, 'true')
        } else if (option.hasAttribute(HIDDEN_ATTR)) {
          option.removeAttribute(HIDDEN_ATTR)
        }
      }

      /** Idempotent by construction: when the DOM already matches the desired
       * state this performs ZERO DOM writes, so it cannot emit MutationObserver
       * records that feed another run. */
      function applyMenus(styleTag, expandedByMenu, manualCollapsedByMenu, keyboardNavAt) {
        const limit = getReferenceCollapse().limit
        const keyboardActive = Date.now() - keyboardNavAt < 1500
        for (const menu of Array.from(document.querySelectorAll('[data-trigger-menu]'))) {
          const viewport = menu.querySelector('[role="listbox"]')
          if (viewport === null) continue
          const sections = sectionsOf(viewport)
          const buttons = Array.from(viewport.querySelectorAll('[' + TOGGLE_ATTR + ']'))
          // The slash-command menu has no @ section headings: leave it alone,
          // but clean any stale buttons we inserted earlier.
          const activeSections = sections.some(section => section.key !== '__default__') ? sections : []
          const keepButtons = new Set()
          let expanded = expandedByMenu.get(menu)
          if (expanded === undefined) {
            expanded = new Set()
            expandedByMenu.set(menu, expanded)
          }
          let manual = manualCollapsedByMenu.get(menu)
          if (manual === undefined) {
            manual = new Set()
            manualCollapsedByMenu.set(menu, manual)
          }
          const active = viewport.getAttribute('aria-activedescendant')
          const activeEl = active ? document.getElementById(active) : null
          for (const section of activeSections) {
            const total = section.options.length
            const activeIndex = activeEl === null ? -1 : section.options.indexOf(activeEl)
            let isExpanded = limit === 0 || expanded.has(section.key)
            if (!isExpanded && keyboardActive && !manual.has(section.key) && activeIndex >= limit) {
              isExpanded = true
              expanded.add(section.key)
              manual.delete(section.key)
            }
            const visible = isExpanded ? total : Math.min(limit, total)
            section.options.forEach((option, index) => setHidden(option, index >= visible))
            const existing = buttons.filter(b => b.getAttribute(SECTION_ATTR) === section.key)
            if (limit === 0 || total <= limit) continue
            const anchor = section.options[visible - 1]
            if (anchor === null || anchor === undefined || anchor.parentNode === null) continue
            let button = existing[0]
            if (button === undefined) {
              button = document.createElement('button')
              button.type = 'button'
              button.tabIndex = -1
              button.setAttribute(TOGGLE_ATTR, '')
              button.setAttribute(SECTION_ATTR, section.key)
            }
            keepButtons.add(button)
            const nextExpanded = isExpanded ? 'true' : 'false'
            if (button.getAttribute('data-ls-ref-expanded') !== nextExpanded) {
              button.setAttribute('data-ls-ref-expanded', nextExpanded)
            }
            const nextText = isExpanded ? '收起' : '展开剩余 ' + (total - visible) + ' 项'
            if (button.textContent !== nextText) button.textContent = nextText
            if (anchor.nextSibling !== button || button.parentNode !== anchor.parentNode) {
              anchor.parentNode.insertBefore(button, anchor.nextSibling)
            }
          }
          for (const button of buttons) {
            if (!keepButtons.has(button)) button.remove()
          }
        }
      }

      function apply(ctx) {
        if (typeof document === 'undefined' || document.body === null) return
        const styleTag = document.createElement('style')
        styleTag.dataset.plugin = NS
        styleTag.textContent = CSS
        document.head.appendChild(styleTag)
        const expandedByMenu = new WeakMap()
        const manualCollapsedByMenu = new Map()
        let keyboardNavAt = 0
        let scheduled = false
        let broken = false
        let runTimes = []
        // Hard circuit breaker: even if an external script/React fights our DOM
        // edits and keeps firing non-owned childList records, stop after 25
        // observer-driven passes per second and restore the native menu instead
        // of pinning the renderer main thread forever.
        const MAX_RUNS_PER_WINDOW = 25
        const WINDOW_MS = 1000
        const cleanDom = () => {
          for (const button of Array.from(document.querySelectorAll('[' + TOGGLE_ATTR + ']'))) button.remove()
          for (const option of Array.from(document.querySelectorAll('[' + HIDDEN_ATTR + ']'))) option.removeAttribute(HIDDEN_ATTR)
        }
        const schedule = () => {
          if (scheduled || broken) return
          scheduled = true
          queueMicrotask(() => {
            scheduled = false
            if (broken) return
            const now = Date.now()
            runTimes = runTimes.filter(t => now - t < WINDOW_MS)
            runTimes.push(now)
            if (runTimes.length > MAX_RUNS_PER_WINDOW) {
              broken = true
              observer.disconnect()
              try { cleanDom() } catch {}
              try { console.warn('[dsh-local-suite] @ 候选折叠触发循环保护，已恢复原生列表') } catch {}
              return
            }
            try { applyMenus(styleTag, expandedByMenu, manualCollapsedByMenu, keyboardNavAt) } catch {}
          })
        }
        const ownNode = (node) => node && node.nodeType === 1 && (
          node.hasAttribute?.(TOGGLE_ATTR) || node.closest?.('[' + TOGGLE_ATTR + ']')
        )
        // Never observe aria-activedescendant: DSH rewrites it (even with an
        // identical value) whenever list DOM changes, and browsers emit a
        // MutationRecord for same-value writes. Keyboard auto-expand is driven
        // by keydown (which already runs after DSH updates the attribute).
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            if (record.type !== 'childList') continue
            const nodes = [...record.addedNodes, ...record.removedNodes]
            if (nodes.length === 0 || nodes.every(ownNode)) continue
            schedule()
            return
          }
        })
        const startObserver = () => observer.observe(document.body, { childList: true, subtree: true })
        startObserver()
        const onKeyDown = (event) => {
          if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) {
            keyboardNavAt = Date.now()
            for (const set of manualCollapsedByMenu.values()) set.clear()
            schedule()
          }
        }
        const onToggle = (event) => {
          const button = event.target?.closest?.('[' + TOGGLE_ATTR + ']')
          if (button === null || button === undefined) return
          event.preventDefault()
          event.stopPropagation()
          const menu = button.closest('[data-trigger-menu]')
          if (menu === null) return
          let expanded = expandedByMenu.get(menu)
          if (expanded === undefined) {
            expanded = new Set()
            expandedByMenu.set(menu, expanded)
          }
          const key = button.getAttribute(SECTION_ATTR)
          let manual = manualCollapsedByMenu.get(menu)
          if (manual === undefined) {
            manual = new Set()
            manualCollapsedByMenu.set(menu, manual)
          }
          if (button.getAttribute('data-ls-ref-expanded') === 'true') {
            expanded.delete(key)
            manual.add(key)
          } else {
            expanded.add(key)
            manual.delete(key)
          }
          try { applyMenus(styleTag, expandedByMenu, manualCollapsedByMenu, keyboardNavAt) } catch {}
        }
        document.addEventListener('mousedown', onToggle, true)
        document.addEventListener('keydown', onKeyDown, true)
        const offSettings = subscribeReferenceCollapse(() => {
          broken = false
          runTimes = []
          startObserver()
          schedule()
        })
        ctx.effect(() => () => {
          offSettings()
          manualCollapsedByMenu.clear()
          document.removeEventListener('mousedown', onToggle, true)
          document.removeEventListener('keydown', onKeyDown, true)
          observer.disconnect()
          styleTag.remove()
          cleanDom()
        }, NS + ': observers')
        schedule()

        if (suite && typeof suite.registerSettingsSection === 'function') {
          const disposeSection = suite.registerSettingsSection({
            id: 'reference-collapse',
            tab: 'general',
            order: 20,
            title: () => '@ 候选折叠',
            render: () => h(ReferenceCollapseSettings),
          })
          ctx.effect(() => disposeSection, NS + ': settings section')
        }
      }

      return { inject: [], apply }
    }

    // ---- feature: conversation-tabs ----
    function make_conversation_tabs(require, suite) {
      const React = require('react')
      const h = React.createElement
      const { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } = React
      let ReactDOMClient = {}
      try { ReactDOMClient = require('react-dom/client') || {} } catch {}
      const createBlankRoot = ReactDOMClient.createRoot || ReactDOMClient.default?.createRoot

      const NS = 'dsh-conversation-tabs'
      const STORAGE_KEY = 'dsh-conversation-tabs:v1'
      const REFRESH_ID = '__local-suite-tabs-refresh__'
      /** DSH always renders the chat view first (FIXED_VIEW_ID in view-pins.ts). */
      const FIXED_TAB_ID = 'chat'

      /** Minimal standard props for rendering a `conversation.view` entry outside
       * a live SessionProvider (blank hero). Views that only need sessionId or
       * global sources render normally; views that truly require session state
       * fall back to a clear notice instead of blanking the column. */
      const hookFor = (value) => (...args) => {
        const selector = args.find(arg => typeof arg === 'function')
        try { return selector ? selector(value) : value } catch { return value }
      }
      function fallbackViewProps(sessionId) {
        const empty = {}
        const noop = () => {}
        return {
          sessionId,
          t: key => key,
          useSession: hookFor(undefined),
          useSessions: hookFor({ byId: {}, items: [], phase: 'ready' }),
          useConversation: hookFor({ views: { get: () => undefined, grouped: () => undefined }, activeTargets: new Set() }),
          useSessionStatus: hookFor(empty),
          useSessionRetainInfo: hookFor(empty),
          useWorkspaces: hookFor({ items: [], phase: 'ready' }),
          useTheme: hookFor(empty),
          useInput: hookFor(empty),
          useProjection: hookFor(empty),
          useTrajectory: hookFor(empty),
          useRemoteAccess: () => true,
          useAccess: () => true,
          useSessionAccess: () => true,
          useWorkspaceAccess: () => true,
          useDocumentPortal: () => null,
          useDocumentViewport: () => empty,
          useMediaQuery: () => false,
          useMobile: () => false,
          inputActions: empty,
          inspectCall: undefined,
          inspectRequest: undefined,
          viewRequest: null,
          openView: noop,
          completeViewRequest: noop,
        }
      }
      class BlankViewBoundary extends React.Component {
        constructor(props) {
          super(props)
          this.state = { error: null }
        }
        static getDerivedStateFromError(error) { return { error } }
        componentDidUpdate(prev) {
          if (prev.resetKey !== this.props.resetKey && this.state.error !== null) this.setState({ error: null })
        }
        render() {
          if (this.state.error !== null) {
            return h('div', {
              style: {
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                gap: 8, height: '100%', padding: 24, textAlign: 'center',
                color: 'var(--dsw-alias-label-secondary)', fontSize: 13,
              },
            },
            h('div', null, '此视图需要对话开始后查看'),
            h('div', { style: { fontSize: 12, opacity: 0.75 } }, '发送首条消息后，顶部标签会自动切到该视图'))
          }
          return this.props.children
        }
      }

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

      /** On a blank/new conversation DSH renders no native view tab strip
       * (`conversation.header` can also render empty). Anchor our strip into
       * the conversation column root (`[data-slot="conversation.header"]`
       * parent, which is a flex column) right after the header slot anchor,
       * and withdraw it as soon as native `[data-conversation-tabs]` appears.
       * Every `conversation.view` entry is rendered directly from its
       * registered component in a per-container React root, so newly added
       * views work automatically without code changes; the chosen tab is also
       * forwarded to the native tab once the conversation starts (native
       * `selectView` updates `uiConversation` and the persisted view). */
      function installBlankTabs(ctx) {
        const BLANK_ATTR = 'data-ls-blank-tabs'
        const BTN_ATTR = 'data-ls-blank-tab'
        const VIEW_ATTR = 'data-ls-blank-view'
        const DOCK_ATTR = 'data-ls-blank-dock'
        const CSS = `
[${BLANK_ATTR}] {
  position: relative; z-index: 4; flex: none; box-sizing: border-box;
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 24px;
  width: 100%; min-height: 40px; padding: 0 28px;
  background: var(--dsw-alias-bg-base);
  border-bottom: 0.5px solid var(--dsw-alias-border-l3);
}
[${BTN_ATTR}] {
  position: relative; box-sizing: border-box; height: 40px; padding: 0 4px;
  border: 0; background: transparent;
  font: inherit; font-size: 13px; line-height: 16px; font-weight: 400;
  color: var(--dsw-alias-label-tertiary); cursor: pointer;
}
[${BTN_ATTR}][aria-selected="true"] {
  color: var(--dsw-alias-state-business-primary); font-weight: 600;
}
[${BTN_ATTR}][aria-selected="true"]::after {
  content: ''; position: absolute; right: 4px; bottom: -0.5px; left: 4px;
  height: 2px; border-radius: 2px; background: var(--dsw-alias-state-business-primary);
}
[${VIEW_ATTR}] {
  position: absolute; top: var(--ls-blank-tabs-h, 40px); right: 0;
  bottom: var(--ls-blank-view-bottom, 0px); left: 0;
  z-index: 3; overflow: auto; background: var(--dsw-alias-bg-base);
}
/* In the blank hero DSH centers the composer seat vertically. Dock the seat
   to the column floor while a view tab is open, exactly like DSH's active
   phase rule, so the view fills all space between the tab strip and it. */
[${DOCK_ATTR}="true"] [data-composer-seat] {
  margin-top: auto !important;
}
`
        if (typeof document === 'undefined' || document.body === null) return () => {}
        const style = document.createElement('style')
        style.dataset.plugin = 'dsh-local-suite-blank-tabs'
        style.textContent = CSS
        document.head.appendChild(style)
        const activeByAnchor = new WeakMap()
        const pendingByContainer = new WeakMap()
        const mountedByContainer = new WeakMap()
        const mountedRoots = new Set()
        let scheduled = false
        const ownNode = (node) => node && node.nodeType === 1 && (
          node.hasAttribute?.(BLANK_ATTR) || node.hasAttribute?.(BTN_ATTR)
          || node.hasAttribute?.(VIEW_ATTR) || node.hasAttribute?.(DOCK_ATTR)
          || node.closest?.('[' + BLANK_ATTR + ']')
          || node.closest?.('[' + VIEW_ATTR + ']')
        )
        const unmountBlankView = (container) => {
          const mounted = mountedByContainer.get(container)
          if (mounted === undefined) return
          mountedByContainer.delete(container)
          mountedRoots.delete(mounted.root)
          try { mounted.root?.unmount?.() } catch {}
          mounted.panel.remove()
        }
        /** Dock the composer seat to the floor while a view tab is open, and
         * align the overlay exactly between the tab strip's bottom edge and the
         * composer seat's top edge — the same geometry DSH uses after the first
         * message, without faking a conversation event. */
        const setDock = (container, enabled) => {
          const scroll = container.querySelector?.('[data-conversation-scroll]') ?? container
          if (enabled) scroll.setAttribute?.(DOCK_ATTR, 'true')
          else scroll.removeAttribute?.(DOCK_ATTR)
        }
        const updateViewGeometry = (container, panel, row) => {
          if (!panel?.style || !container?.getBoundingClientRect) return
          const rootRect = container.getBoundingClientRect()
          const rowRect = row?.getBoundingClientRect?.()
          const top = rowRect ? Math.max(0, rowRect.bottom - rootRect.top) : 40
          const seat = container.querySelector('[data-composer-seat], [data-conversation-region="composer"]')
          const seatTop = seat?.getBoundingClientRect?.().top
          const available = Math.max(0, rootRect.bottom - rootRect.top - top)
          const bottom = seatTop === undefined
            ? 0
            : Math.min(Math.max(0, rootRect.bottom - seatTop), Math.max(0, available - 120))
          panel.style.top = top + 'px'
          panel.style.bottom = bottom + 'px'
        }
        const mountBlankView = (container, tab, sessionId, row) => {
          const entry = viewEntries(ctx.slots).find(item => item.options.id === tab.id)
          const Component = entry?.component
          const panel = document.createElement('div')
          panel.setAttribute(VIEW_ATTR, tab.id)
          updateViewGeometry(container, panel, row)
          const mountPoint = document.createElement('div')
          if (mountPoint.style) {
            mountPoint.style.width = '100%'
            mountPoint.style.height = '100%'
          }
          panel.appendChild(mountPoint)
          container.appendChild(panel)
          let root = null
          const canRender = typeof Component === 'function'
            || (typeof Component === 'object' && Component !== null)
          if (canRender && typeof createBlankRoot === 'function') {
            try {
              root = createBlankRoot(mountPoint) ?? null
              if (root !== null) {
                mountedRoots.add(root)
                root.render?.(h(BlankViewBoundary, { resetKey: tab.id + ':' + sessionId },
                  h(Component, fallbackViewProps(sessionId))))
              }
            } catch {}
          }
          if (root === null) {
            mountPoint.textContent = '此视图需要在对话开始后查看'
            if (mountPoint.style) {
              mountPoint.style.display = 'flex'
              mountPoint.style.alignItems = 'center'
              mountPoint.style.justifyContent = 'center'
              mountPoint.style.color = 'var(--dsw-alias-label-secondary)'
              mountPoint.style.fontSize = '13px'
            }
          }
          mountedByContainer.set(container, { root, panel, tabId: tab.id, sessionId })
        }
        const syncBlankView = (container, tab, sessionId, row) => {
          const mounted = mountedByContainer.get(container)
          if (tab === undefined || tab.id === FIXED_TAB_ID) {
            setDock(container, false)
            unmountBlankView(container)
            return
          }
          setDock(container, true)
          if (mounted !== undefined && mounted.tabId === tab.id && mounted.sessionId === sessionId) {
            updateViewGeometry(container, mounted.panel, row)
            return
          }
          unmountBlankView(container)
          mountBlankView(container, tab, sessionId, row)
        }
        const onResize = () => {
          for (const row of Array.from(document.querySelectorAll('[' + BLANK_ATTR + ']'))) {
            const container = row.parentElement
            const mounted = container ? mountedByContainer.get(container) : undefined
            if (mounted !== undefined) updateViewGeometry(container, mounted.panel, row)
          }
        }
        if (typeof window !== 'undefined') window.addEventListener?.('resize', onResize)
        const forwardToNativeTab = (container, tab) => {
          const strip = container.querySelector('[data-conversation-tabs]')
          if (strip === null || tab === undefined) return false
          const target = Array.from(strip.querySelectorAll('[role="tab"]'))
            .find(el => (el.textContent ?? '').trim() === tab.label)
          if (target === undefined) return false
          target.click()
          return true
        }
        const applyBlankTabs = () => {
          let hiddenList = []
          if (typeof suite.getHiddenConversationTabs === 'function') hiddenList = suite.getHiddenConversationTabs()
          else {
            try {
              const saved = JSON.parse(window.localStorage.getItem('dsh-sidebar-tidy:v1') || 'null')
              if (Array.isArray(saved?.hiddenTabs)) hiddenList = saved.hiddenTabs
            } catch {}
          }
          const hidden = new Set(hiddenList)
          const hideAll = document.body.getAttribute('data-dst-conv-tabs') === 'hidden'
          const sessionId = currentSessionId(ctx)
          const entries = viewEntries(ctx.slots)
            .map(entry => ({ id: entry.options.id, label: resolveLabel(entry), order: entry.options.order ?? 0 }))
            .sort((a, b) => a.order - b.order)
          for (const anchor of Array.from(document.querySelectorAll('[data-slot="conversation.header"]'))) {
            const container = anchor.parentElement
            if (container === null) continue
            const previous = container.querySelector('[' + BLANK_ATTR + ']')
            if (previous !== null) previous.remove()
            const nativeStrip = container.querySelector('[data-conversation-tabs]')
            const phaseActive = container.getAttribute?.('data-phase') === 'active'
            if (nativeStrip !== null || phaseActive) {
              setDock(container, false)
              unmountBlankView(container)
              const pending = pendingByContainer.get(container)
              if (pending !== undefined) {
                queueMicrotask(() => {
                  if (forwardToNativeTab(container, pending)) pendingByContainer.delete(container)
                })
              }
              continue
            }
            if (hideAll) {
              setDock(container, false)
              unmountBlankView(container)
              continue
            }
            const visible = entries.filter(tab => !hidden.has(tab.label) && !hidden.has(tab.id))
            if (visible.length <= 1) {
              setDock(container, false)
              unmountBlankView(container)
              continue
            }
            const active = activeByAnchor.get(anchor) ?? FIXED_TAB_ID
            const row = document.createElement('div')
            row.setAttribute(BLANK_ATTR, 'on')
            row.setAttribute('role', 'tablist')
            for (const tab of visible) {
              const button = document.createElement('button')
              button.type = 'button'
              button.setAttribute('role', 'tab')
              button.setAttribute(BTN_ATTR, tab.id)
              button.setAttribute('aria-selected', tab.id === active ? 'true' : 'false')
              button.textContent = tab.label
              button.setAttribute('title', '在新会话打开「' + tab.label + '」视图')
              button.addEventListener('click', () => {
                activeByAnchor.set(anchor, tab.id)
                pendingByContainer.set(container, tab)
                applyBlankTabs()
              })
              row.appendChild(button)
            }
            container.insertBefore(row, anchor.nextSibling)
            syncBlankView(container, visible.find(tab => tab.id === active), sessionId, row)
          }
        }
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            if (record.type === 'childList') {
              const nodes = [...record.addedNodes, ...record.removedNodes]
              if (nodes.length === 0 || nodes.every(ownNode)) continue
            } else if (record.type === 'attributes' && ownNode(record.target)) {
              continue
            }
            if (scheduled) return
            scheduled = true
            queueMicrotask(() => { scheduled = false; applyBlankTabs() })
            return
          }
        })
        observer.observe(document.body, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['data-dst-conv-tabs', 'data-phase'],
        })
        const unsubViews = ctx.slots?.subscribe?.('conversation.view', applyBlankTabs)
        applyBlankTabs()
        return () => {
          unsubViews?.()
          observer.disconnect()
          if (typeof window !== 'undefined') window.removeEventListener?.('resize', onResize)
          style.remove()
          for (const root of [...mountedRoots]) { try { root?.unmount?.() } catch {} }
          mountedRoots.clear()
          for (const el of Array.from(document.querySelectorAll('[' + BLANK_ATTR + ']'))) el.remove()
          for (const el of Array.from(document.querySelectorAll('[' + VIEW_ATTR + ']'))) el.remove()
          for (const el of Array.from(document.querySelectorAll('[' + DOCK_ATTR + ']'))) el.removeAttribute(DOCK_ATTR)
        }
      }

      return {
        inject: ['slots', 'locale', 'conversation', 'sessions', 'uiConversation'],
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
          const BlankTabsLifecycle = () => {
            useEffect(() => installBlankTabs(ctx), [])
            return null
          }
          slots.inject('shell.overlay', () => slots.register({
            name: 'shell.overlay',
            id: 'local-suite.conversation-tabs.blank-tabs',
            order: 319,
            locale: NS,
          }, BlankTabsLifecycle))
        },
      }
    }

    // ---- feature: entry-menu ----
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

    // ---- feature: rainbow ----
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

    return {
      inject: [],
      apply(ctx) {
        const mountGated = (id, make, key) => {
          let fork
          const sync = () => {
            if (getSuiteSwitch(key)) {
              if (fork === undefined) {
                try { fork = ctx.plugin(make(require, suite)) }
                catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }
              }
            } else if (fork !== undefined) {
              const old = fork
              fork = undefined
              Promise.resolve(old).then((instance) => { try { instance?.dispose?.() } catch {} }).catch(() => {})
            }
          }
          sync()
          ctx.effect(() => subscribeSuiteSwitches(sync), 'dsh-local-suite-sidebar:gate:' + id)
        }
        const mount = (id, make) => {
          try { ctx.plugin(make(require, suite)) }
          catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }
        }
        mountGated('sidebar-tidy', make_sidebar_tidy, 'visibility')
        mountGated('reference-collapse', make_reference_collapse, 'referenceCollapse')
        mountGated('conversation-tabs', make_conversation_tabs, 'conversationTabs')
        mountGated('entry-menu', make_entry_menu, 'visibility')
        mount('rainbow', make_rainbow)
      },
    }
  },
})
