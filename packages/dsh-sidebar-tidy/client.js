/**
 * dsh-sidebar-tidy — browser half.
 *
 * Two layers of control, both persisted in localStorage:
 *
 *  1. Hide-all switches for three regions:
 *     - the left workspace/session region (`sidebar.workspaces`);
 *     - the plugin panel rows (`sidebar.panellist`);
 *     - the conversation View tab strip (`data-conversation-tabs`).
 *  2. Per-item visibility for the same three regions. The Settings card lists
 *     the live items (text only, no icons) and each checkbox hides or shows
 *     one tab / plugin row / workspace subtree.
 *
 * Quick hide-all controls stay in the `sidebar.footer.action` seat. Hiding is
 * applied as inline `display` on the owning elements and re-applied after DOM
 * changes, so no React tree of another plugin is replaced.
 */
window.__ModuleLoader__.load({ id: 'dsh-sidebar-tidy', factory: (require) => {
  var module = { exports: {} }
  var exports = module.exports

  const React = require('react')

  let primitives = null
  try {
    const loaded = require('@deepseek-ai/dsh-client-ui-primitives')
    primitives = loaded && loaded.default ? loaded.default : loaded
  } catch {
    primitives = null
  }

  function GearIcon(size) {
    const P = primitives
    if (P !== null && typeof P.IconSettingsOutlineMedium === 'function') {
      return React.createElement(P.IconSettingsOutlineMedium, { size })
    }
    return React.createElement('svg', {
      width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
      stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': 'true',
    }, [
      React.createElement('circle', { key: 'c', cx: 8, cy: 8, r: 2.3 }),
      React.createElement('path', { key: 'p', d: 'M8 1.6v1.7M8 12.7v1.7M1.6 8h1.7M12.7 8h1.7M3.5 3.5l1.2 1.2M11.3 11.3l1.2 1.2M12.5 3.5l-1.2 1.2M4.7 11.3l-1.2 1.2' }),
    ])
  }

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
    hiddenBottom: ['设置'],
    pluginOrder: [],
    compactHeader: true,
    showPluginMore: false,
    showMoreTrigger: false,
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
      hiddenBottom: value.hiddenBottom === undefined ? ['设置'] : stringList(value.hiddenBottom),
      pluginOrder: stringList(value.pluginOrder),
      compactHeader: value.compactHeader !== false,
      showPluginMore: value.showPluginMore === true,
      showMoreTrigger: value.showMoreTrigger === true,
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
  let state = normalizedStored !== null && normalizedStored.remember ? { ...normalizedStored } : { ...DEFAULTS }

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
  }

  const listeners = new Set()
  const catalogListeners = new Set()
  let lastHidden = { tabs: 0, plugins: 0, workspaces: 0 }
  let accountTriggerEl = null

  function paint() {
    const body = document.body
    if (body === null) return
    body.setAttribute(WORKSPACE_ATTR, state.workspace)
    body.setAttribute(PLUGINS_ATTR, state.plugins)
    body.setAttribute(TABS_ATTR, state.convTabs)
    body.setAttribute('data-dst-footer', state.showFooter ? 'on' : 'off')
    body.setAttribute('data-dst-layout', state.compactHeader ? 'on' : 'off')
  }

  function notify() {
    for (const listener of listeners) {
      try { listener(state) } catch { /* a broken subscriber must not break the toggle */ }
    }
  }

  function commit(patch) {
    state = { ...state, ...patch }
    if (state.remember) writeStored(STORAGE_KEY, state)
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
    React.useEffect(() => subscribeCatalog(() => force()), [])
    return {
      tabs: Array.isArray(catalog.tabs) ? catalog.tabs : [],
      plugins: Array.isArray(catalog.plugins) ? catalog.plugins : [],
      workspaces: Array.isArray(catalog.workspaces) ? catalog.workspaces : [],
      bottom: Array.isArray(catalog.bottom) && catalog.bottom.length > 0 ? catalog.bottom : ['设置', '意见反馈', '登录'],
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
    if (dragInstalled) return
    dragInstalled = true

    // Make the row draggable right before a drag gesture can start, even if a
    // React re-render just stripped the attribute.
    document.addEventListener('pointerdown', (event) => {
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
    }, true)

    document.addEventListener('dragstart', (event) => {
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
    }, true)

    document.addEventListener('dragover', (event) => {
      if (dragState === null) return
      if (!inPluginNav(event.target)) return
      event.preventDefault()
      try { event.dataTransfer.dropEffect = 'move' } catch { /* ignore */ }
    }, true)

    document.addEventListener('drop', (event) => {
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
    }, true)

    document.addEventListener('dragend', () => {
      dragState = null
      for (const element of document.querySelectorAll('[data-dst-drag-label]')) {
        element.style.opacity = ''
      }
      setTimeout(() => { justDragged = false }, 60)
    }, true)

    // A drag that ends on a panel button must not also open that panel.
    document.addEventListener('click', (event) => {
      if (!justDragged) return
      if (inPluginNav(event.target)) {
        event.preventDefault()
        event.stopPropagation()
      }
      justDragged = false
    }, true)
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
      if (!state.showPluginMore) {
        for (const label of ['更多', 'More']) {
          const quoted = '"' + label + '"'
          rules.push('[data-sidebar-scrollport] nav > *:has(button[aria-label=' + quoted + ']){display:none!important}')
          rules.push('[data-sidebar-scrollport] nav button[aria-label=' + quoted + ']{display:none!important}')
        }
      }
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
      ensureRulesTag().textContent = rules.join('\n')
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
    const next = { tabs, plugins, workspaces, bottom: Array.isArray(catalog.bottom) ? catalog.bottom : ['设置', '意见反馈', '登录'] }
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
  background: var(--dsw-alias-bg-secondary, rgba(127,127,127,.09));
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 12px; line-height: 1; white-space: nowrap;
  cursor: pointer; transition: background .15s ease, color .15s ease;
}
.dst-btn:hover { background: var(--dsw-alias-bg-hover, rgba(127,127,127,.16)); color: var(--dsw-alias-label-primary, inherit); }
.dst-btn[data-off="true"] { color: var(--dsw-alias-label-tertiary, #9ca3af); opacity: .7; }
.dst-btn:focus-visible { outline: 2px solid var(--ds-blue, #4f8cff); outline-offset: 1px; }
.dst-card { display: flex; flex-direction: column; gap: 14px; }
.dst-card h3 { margin: 0; font-size: 14px; font-weight: 600; }
.dst-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.dst-row-label { display: flex; flex-direction: column; gap: 2px; }
.dst-row-title { font-size: 13px; color: var(--dsw-alias-label-primary, inherit); }
.dst-row-desc { font-size: 12px; color: var(--dsw-alias-label-secondary, #6b7280); }
.dst-seg { display: inline-flex; padding: 2px; border-radius: 8px; background: var(--dsw-alias-bg-secondary, rgba(127,127,127,.1)); }
.dst-seg button { border: 0; background: transparent; color: var(--dsw-alias-label-secondary, #6b7280); font-size: 12px; padding: 4px 10px; border-radius: 6px; cursor: pointer; }
.dst-seg button[aria-pressed="true"] { background: var(--dsw-alias-bg-elevated, #fff); color: var(--dsw-alias-label-primary, inherit); box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.dst-check { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.dst-hint { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary, #6b7280); }
.dst-section { display: flex; flex-direction: column; gap: 6px; border-top: 1px solid var(--dsw-alias-border, rgba(127,127,127,.16)); padding-top: 10px; }
.dst-section-head { display: flex; align-items: center; justify-content: space-between; }
.dst-section-actions { display: inline-flex; align-items: center; gap: 6px; }
.dst-section-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary, #6b7280); }
.dst-refresh { border: 0; background: transparent; color: var(--ds-blue, #4f8cff); font-size: 12px; cursor: pointer; padding: 2px 4px; }
.dst-list { display: flex; flex-direction: column; gap: 2px; max-height: 150px; overflow: auto; }
.dst-list-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-primary, inherit); padding: 3px 4px; border-radius: 6px; }
.dst-list-main { display: flex; align-items: center; gap: 8px; flex: 1; cursor: pointer; }
.dst-move { display: inline-flex; gap: 2px; }
.dst-move-btn { border: 0; background: transparent; color: var(--dsw-alias-label-secondary, #6b7280); cursor: pointer; font-size: 12px; line-height: 1; padding: 2px 5px; border-radius: 4px; }
.dst-move-btn:hover { background: var(--dsw-alias-bg-hover, rgba(127,127,127,.14)); color: var(--dsw-alias-label-primary, inherit); }
.dst-list-item:hover { background: var(--dsw-alias-bg-hover, rgba(127,127,127,.1)); }
.dst-reset-row { padding-top: 8px; }
.dst-reset {
  padding: 8px 12px; border: 1px solid var(--dsw-alias-border, rgba(127,127,127,.3)); border-radius: 8px;
  background: transparent; color: var(--dsw-alias-label-primary, inherit); font-size: 13px; cursor: pointer;
}
.dst-reset:hover { background: var(--dsw-alias-bg-hover, rgba(127,127,127,.12)); }
[data-sidebar-scrollport] nav > [data-dst-drag-label] { cursor: grab; }
[data-sidebar-scrollport] nav > [data-dst-drag-label]:active { cursor: grabbing; }
[data-sidebar-scrollport] nav > [data-dst-settings-row] {
  display: flex; align-items: center; gap: 8px; min-height: 32px;
  margin-top: 2px; padding: 5px 12px; box-sizing: border-box;
  border: 0; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-primary, inherit); font: inherit; line-height: 22px; text-align: left;
  cursor: pointer;
}
[data-sidebar-scrollport] nav > [data-dst-settings-row]:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.14));
}
body[data-dst-layout="on"] [class*="logoRow"] { display: none !important; }
body[data-dst-layout="on"] [data-slot="sidebar.session.action"] { display: contents !important; }
body[data-dst-layout="on"] [class*="newSessionRow"] button[aria-label="新建会话"] {
  flex: 0 0 auto !important; width: 38px !important; min-width: 38px !important; padding: 0 !important;
}
body[data-dst-layout="on"] [class*="newSessionRow"] button[aria-label="新建会话"] [class*="newSessionLabel"]:not([class*="newSessionLabelMask"]),
body[data-dst-layout="on"] [class*="newSessionRow"] button[aria-label="新建会话"] [class*="newSessionShortcut"] { display: none !important; }
.dst-gear {
  flex: none; display: inline-flex; align-items: center; justify-content: center;
  width: 38px; height: 38px; padding: 0; box-sizing: border-box;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(127,127,127,.28));
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-button-elevated-fill, transparent);
  color: var(--dsw-alias-label-secondary, #6b7280); cursor: pointer;
}
.dst-gear:hover { background: var(--dsw-alias-button-floating-hover, rgba(127,127,127,.14)); color: var(--dsw-alias-label-primary, inherit); }
.dst-list-empty { font-size: 12px; color: var(--dsw-alias-label-tertiary, #9ca3af); padding: 2px 4px; }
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

  function SettingsGearButton() {
    const current = useTidyState()
    if (!current.compactHeader) return null
    return React.createElement('button', {
      type: 'button',
      className: 'dst-gear',
      title: '设置',
      'aria-label': '设置',
      onClick: () => { openSettings() },
    }, GearIcon(16))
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
      React.createElement('input', {
        key: 'input', type: 'checkbox', checked: props.checked,
        onChange: (event) => { props.onChange(event.target.checked) },
      }),
      React.createElement('span', { key: 'text' }, props.label),
    ])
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
          React.createElement('button', {
            key: 'refresh', type: 'button', className: 'dst-refresh',
            onClick: () => { scanCatalog() },
          }, '刷新'),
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
              React.createElement('input', {
                key: 'check', type: 'checkbox', checked: !props.hidden.includes(item.label),
                onChange: (event) => { props.onToggle(item.label, event.target.checked) },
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
    const next = new Set(state[field])
    if (visible) next.delete(label)
    else next.add(label)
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
          style: { padding: '20px', color: '#ff6b6b', fontSize: '13px', whiteSpace: 'pre-wrap', fontFamily: 'monospace' },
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
        key: 'bottom-list', title: '逐项：底部「更多」菜单（设置 / 意见反馈 / 登录）',
        items: items.bottom.map((label) => ({ label, depth: 0 })),
        hidden: current.hiddenBottom,
        onToggle: (label, visible) => { toggleHidden('hiddenBottom', label, visible) },
        onShowAll: () => { commit({ hiddenBottom: [] }) },
      }),
      React.createElement(CheckRow, {
        key: 'pluginMore', checked: current.showPluginMore, label: '在插件栏显示「更多」（上面插件栏里的「更多」）',
        onChange: (value) => { commit({ showPluginMore: value }) },
      }),
      React.createElement(CheckRow, {
        key: 'more', checked: current.showMoreTrigger, label: '在左下角显示「更多」账号菜单（底部的「更多」：设置 / 意见反馈 / 登录）',
        onChange: (value) => { commit({ showMoreTrigger: value }) },
      }),
      React.createElement(CheckRow, {
        key: 'compact', checked: current.compactHeader, label: '紧凑顶部：去掉 logo 行、新会话只留加号、设置图标放在新会话左边',
        onChange: (value) => { commit({ compactHeader: value }) },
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
        '整块开关 + 逐项勾选。取消勾选即隐藏，重新勾选或点「全部显示」即可恢复。两个「更多」分别由下面两个开关控制。任何时候按 Ctrl + , 都能打开设置。'),
      React.createElement('div', { key: 'reset-row', className: 'dst-reset-row' }, [
        React.createElement('button', {
          key: 'reset', type: 'button', className: 'dst-reset',
          onClick: () => {
            commit({
              workspace: 'expanded', plugins: 'expanded', convTabs: 'shown',
              hiddenTabs: [], hiddenPlugins: [], hiddenWorkspaces: [], hiddenBottom: [], pluginOrder: [],
              compactHeader: false, showPluginMore: true, showMoreTrigger: true, showFooter: true,
            })
          },
        }, '恢复默认（全部显示，恢复 logo 行和两个「更多」）'),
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
      item.style.display = hidden.has(label) ? 'none' : ''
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

  function isSettingsOpen() {
    return document.querySelector('[data-shortcut-modal="settings"]') !== null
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
      if (!state.showMoreTrigger) accountTriggerEl = trigger
      const row = trigger.closest('[class*="triggerRow"]')
      const target = row !== null ? row : trigger
      target.style.display = state.showMoreTrigger ? '' : 'none'
    } catch { /* best-effort */ }
  }

  function findAccountSettingsItem() {
    const items = findAccountMenuItems()
    for (const item of items) {
      if (/^设置|^Settings/.test((item.textContent || '').trim())) return item
    }
    return null
  }

  function openSettings() {
    try {
      const init = { key: ',', code: 'Comma', ctrlKey: true, bubbles: true, cancelable: true }
      document.dispatchEvent(new KeyboardEvent('keydown', init))
      window.dispatchEvent(new KeyboardEvent('keydown', init))
    } catch { /* synthetic shortcut is a convenience only */ }
    setTimeout(() => {
      if (isSettingsOpen()) return
      const direct = findAccountSettingsItem()
      if (direct !== null) { direct.click(); return }
      const trigger = findAccountTrigger()
      if (trigger === null) return
      const row = trigger.closest('[class*="triggerRow"]')
      if (row !== null) row.style.display = ''
      trigger.click()
      setTimeout(() => {
        const item = findAccountSettingsItem()
        if (item !== null) item.click()
        else if (trigger.isConnected) trigger.click()
        if (row !== null) row.style.display = state.showMoreTrigger ? '' : 'none'
      }, 160)
    }, 160)
  }

  // Settings now lives in the new-session row (registered into sidebar.session.action),
  // so remove any plugin-nav "设置" row injected by an earlier version.
  function removeNavSettingsRow() {
    try {
      for (const node of Array.from(document.querySelectorAll('[data-dst-settings-row]'))) {
        if (typeof node.remove === 'function') node.remove()
      }
    } catch { /* no stale row */ }
  }

  const GEAR_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'

  // Inject the gear just before the New Session button so both share one row.
  function ensureGearButton() {
    try {
      const buttons = Array.from(document.querySelectorAll('button[aria-label="新建会话"]'))
      let button = null
      for (const candidate of buttons) {
        const rect = candidate.getBoundingClientRect()
        if (rect.width > 0 && rect.left < 340 && rect.top < 260) { button = candidate; break }
      }
      if (button === null) return
      const row = button.closest('[class*="newSessionRow"]')
      if (row === null) return
      let gear = null
      for (const child of Array.from(row.children)) {
        if (child.classList && child.classList.contains('dst-gear')) { gear = child; break }
      }
      if (gear === null) {
        gear = document.createElement('button')
        gear.type = 'button'
        gear.className = 'dst-gear'
        gear.title = '设置'
        gear.setAttribute('aria-label', '设置')
        gear.innerHTML = GEAR_SVG
        gear.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          openSettings()
        })
        row.insertBefore(gear, row.firstChild)
      }
      if (gear.getAttribute('data-dst-gear-version') !== '2') {
        gear.innerHTML = GEAR_SVG
        gear.setAttribute('data-dst-gear-version', '2')
      }
      let host = button
      while (host.parentElement !== null && host.parentElement !== row) host = host.parentElement
      if (host.parentElement === row && host !== button && host.style.display !== 'contents') {
        host.style.display = 'contents'
      }
    } catch { /* layout injection is best-effort */ }
  }

  function runTick() {
    applyVisibility()
    scanCatalog()
    removeNavSettingsRow()
    ensureGearButton()
    applyMoreTrigger()
    applyBottomMenu()
    scanBottomMenu()
  }

  /* ---------------------------------------------------------------- apply */

  function apply(ctx) {
    injectCss()
    paint()
    runTick()
    setupDragReorder()
    try {
      localStorage.removeItem('dsh-sidebar-tidy:debug')
      localStorage.removeItem('dsh-sidebar-tidy:dsdebug')
    } catch { /* clear old diagnostic keys */ }

    // Re-apply after the sidebar or tab strip re-renders, and periodically in
    // case a React render resets an inline display we set.
    let timer
    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(runTick, 250)
    }
    try {
      const observer = new MutationObserver(schedule)
      observer.observe(document.body, { childList: true, subtree: true })
      const interval = setInterval(runTick, 1500)
      if (typeof ctx.effect === 'function') {
        ctx.effect(() => () => {
          observer.disconnect()
          clearInterval(interval)
          clearTimeout(timer)
        })
      }
    } catch {
      /* visibility still applies on the next commit */
    }

    const slots = ctx !== null && typeof ctx === 'object' ? ctx.slots : undefined
    if (slots === undefined || slots === null) return

    const safe = (tag, fn) => {
      try { fn() } catch (error) {
        console.warn('[' + NS + '] ' + tag + ' failed: ' + (error && error.message ? error.message : String(error)))
      }
    }

    safe('footer action', () => {
      slots.inject('sidebar.footer.action', () => slots.register({
        name: 'sidebar.footer.action',
        id: 'sidebar-tidy',
        order: 40,
        label: 'Sidebar tidy',
      }, ToggleButtons))
    })

    safe('settings card', () => {
      slots.inject('plugins.bundle.config', () => slots.register({
        name: 'plugins.bundle.config',
        key: NS,
      }, (slotProps) => (slotProps !== null && typeof slotProps === 'object' && slotProps.view === 'summary')
        ? React.createElement('span', null, '整块或逐项控制工作区、插件栏与对话标签')
        : React.createElement(SettingsCard)))
    })

    safe('settings section', () => {
      slots.inject('settings.section', () => slots.register({
        name: 'settings.section',
        id: 'sidebar-tidy',
        order: 8,
        label: () => '侧边栏',
      }, () => React.createElement(SettingsBoundary, null, React.createElement(SettingsCard))))
    })
  }

  exports.apply = apply
  exports.inject = ['slots', 'locale']
  return module.exports
} })
