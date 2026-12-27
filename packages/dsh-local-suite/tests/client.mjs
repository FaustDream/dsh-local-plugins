/**
 * Structural tests for the merged client half. No browser or DSH required.
 *
 * The suite must mount every original feature factory as its own Cordis
 * child plugin so each feature's original `inject` list still gates it.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')

let loaded = null
globalThis.window = { __ModuleLoader__: { load: module => { loaded = module } } }
new Function('window', source)(globalThis.window)
if (loaded === null) throw new Error('client.js did not call __ModuleLoader__.load')

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

check('module id', loaded.id === 'dsh-local-suite')

// The three factories call require('react') (and the minified rainbow module
// requires react too) while they are being constructed. A tolerant stub is
// enough: the factories only define closures until apply() runs.
const stub = new Proxy(function () {}, {
  get(target, prop) {
    if (prop === 'then' || prop === Symbol.toPrimitive) return undefined
    return stub
  },
  apply() { return stub },
  construct() { return {} },
})
const requireStub = id => (id === 'react' ? stub : stub)

let api
try { api = loaded.factory(requireStub) } catch (error) { api = null }
check('factory builds plugin object', !!api && typeof api.apply === 'function')

const mounted = []
const ctx = {
  // If the wrapper called plugin.apply(ctx) directly or touched a service
  // without inject, this fake context would throw / record it.
  plugin(plugin) { mounted.push(plugin); return { then(resolve) { return resolve() } } },
  get effect() { throw new Error('suite wrapper must not call ctx.effect directly') },
  get slots() { throw new Error('suite wrapper must not touch ctx.slots directly') },
  get locale() { throw new Error('suite wrapper must not touch ctx.locale directly') },
}

try { api.apply(ctx) } catch (error) { check('apply runs without touching services', false, String(error)) }

check('mounts seventeen child plugins through ctx.plugin', mounted.length === 17, String(mounted.length))
check('every child is a plugin object', mounted.every(p => p && typeof p.apply === 'function'))

const injects = mounted.map(p => JSON.stringify(p.inject ?? null))
check('session-move keeps its own inject', injects.includes(JSON.stringify(['slots', 'locale', 'remote.commands', 'uiSession', 'sessions'])))
check('sidebar, rainbow, file editor, entry menu and brief sidebar keep their inject', injects.filter(x => x === JSON.stringify(['slots', 'locale'])).length === 5 && injects.includes(JSON.stringify(['slots', 'locale', 'sidebarRightTabs', 'contextMenus'])))
check('conversation tabs feature injects slots, locale, conversation, sessions and uiConversation', injects.includes(JSON.stringify(['slots', 'locale', 'conversation', 'sessions', 'uiConversation'])))
check('conversation tabs have a More-menu entry and a manager overlay', source.includes("id: 'local-suite.conversation-tabs.manage'") && source.includes("id: 'local-suite.conversation-tabs.manager'"))
check('conversation tabs are renamed through slot options and DSH refresh', source.includes('entry.options.label = desired') && source.includes('id: REFRESH_ID'))
check('conversation tabs reorder by patching slot order and triggering refresh', source.includes('entry.options.order = desiredOrder') && source.includes('function moveTab') && source.includes('function reorderTab') && source.includes('onPointerDown: isFixed ? undefined : beginDrag') && source.includes("'data-tabs-move': 'up'") && source.includes("'data-tabs-move': 'down'"))
check('conversation tabs have two mutually exclusive effective scopes', source.includes("scope: value.scope === 'current' ? 'current' : 'global'") && source.includes("function setScope") && source.includes("'data-tabs-scope': 'current'") && source.includes("'data-tabs-scope': 'global'") && source.includes("'aria-pressed': scope === 'current'") && source.includes("'aria-pressed': scope === 'global'") && source.includes('activeLayout(currentSessionId(ctx))'))
check('conversation tabs keep the native label thunks as baseline', source.includes('const baselines = new WeakMap()') && source.includes('baseline.native = entry.options.label') && source.includes('entry.options.label !== baseline.applied') && source.includes('custom !== nativeText'))
check('conversation tab defaults restore native labels and order', source.includes('labels: {}') && source.includes('function resetAll') && source.includes('baseline.nativeOrder') && !source.includes('originalLabels.clear()'))
check('no child depends on the retired betterSidebar service', mounted.every(p => !JSON.stringify(p.inject ?? []).includes('betterSidebar')))

check('feature factories are still inline', ['session-workspace-move', 'sidebar-tidy', 'dsh-ui-composer-rainbow', 'workspace-show-files', 'skills-manager', 'integrated-settings', 'file-editor', 'conversation-tabs', 'entry-menu'].every(s => source.includes(s)))
check('entry menu settings persist in localStorage and default to hidden', source.includes("const STORAGE_KEY = 'dsh-local-suite:entry-menu:v1'") && source.includes('browse: source.browse === true, create: source.create === true') && source.includes("window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))"))
check('entry menu wraps DSH entry-customization in all three More menus', ['sidebar.panellist.actions', 'conversation.session.header.views.actions', 'sidebar.right.tab.guide.actions'].every(s => source.includes(`slot: '${s}'`)) && source.includes("const ENTRY_ID = 'entry-customization'") && source.includes('entry.component = LocalSuiteEntryMenu'))
check('entry menu filters the two footer actions by localized label', source.includes("const installLabel = props.t('install')") && source.includes("const createLabel = props.t('create')") && source.includes('label === installLabel') && source.includes('flags.browse === true') && source.includes('label === createLabel') && source.includes('flags.create === true'))
check('entry menu is a sidebar visibility section with six toggles and reset', source.includes("id: 'entry-menu'") && source.includes("tab: 'sidebar'") && source.includes('data-local-suite-entry-menu-settings') && source.includes("setting: 'entry-menu.' + region.id + '.browse'") && source.includes("setting: 'entry-menu.' + region.id + '.create'") && source.includes("'data-entry-menu-reset': ''") && source.includes('nav: \'更多菜单\''))
check('sidebar plugin panels can default into More without being hidden', source.includes("const PANEL_MORE_KEY = 'dsh-local-suite:panel-more:v1'") && source.includes('function applyPanelMore(slots, onlyNew = false)') && source.includes('injected.setPinned(panel.id, !wantMore)') && source.includes("setting: 'panel-more.allMore'") && source.includes("'data-panel-more-settings': ''") && source.includes('entry-menu: panel more defaults'))
check('sidebar tab renders contributed settings sections', source.includes('suite.GroupedSettings = GroupedSettings') && source.includes("React.createElement(suite.GroupedSettings, { tab: 'sidebar' })"))
check('general tab collects small features while visibility toggles live in sidebar', source.includes("id: 'general'") && source.includes('function GeneralSettings') && source.includes('function GeneralHints') && source.includes('function SessionDragSettings') && source.includes('data-local-suite-session-drag-settings') && source.includes("tab: 'general',\n            order: 10") && source.includes("label: () => '侧边栏与显隐'") && !source.includes('registerSettingsTab({\n            id: \'session-move\'') && !source.includes('registerSettingsTab({\n            id: \'entry-menu\''))
check('entry menu hides empty More triggers via html attributes', source.includes('data-dsh-suite-hide-sidebar-more') && source.includes('data-dsh-suite-hide-rightbar-more') && source.includes('hasUnpinnedPanels(slots)') && source.includes('otherActionEntries(slots, \'sidebar.right.tab.guide.actions\')'))
check('entry menu restores wrapped components on dispose', source.includes('entry.component = record.original') && source.includes('observer.disconnect()') && source.includes('const wrapped = new WeakMap()'))
check('retired file-add-to-chat feature is absent', !source.includes('file-add-to-chat') && !source.includes('addFolderToChatFailed'))

const showFilesInject = JSON.stringify(['contextMenus', 'conversation', 'sessions', 'sidebarRight', 'slots', 'locale'])
check('workspace-show-files injects the menu and rightbar services', injects.includes(showFilesInject))
check('integrated settings owns one section', injects.includes(JSON.stringify(['slots'])) && source.includes("id: 'local-suite-settings'") && source.includes('集成设置'))
check('each settings tab has an error boundary', source.includes('class SettingsTabBoundary') && source.includes('h(SettingsTabBoundary'))
check('settings tab render runs inside the error boundary', source.includes('function SettingsTabBody') && source.includes('h(SettingsTabBody, { tab: current })') && !source.includes('h(SettingsTabBoundary, { key: current.id, tabId: current.id }, current.render({}))'))
check('settings tab crashes are logged for diagnosis', source.includes('componentDidCatch(error, info)'))
check('settings tab error fallback is announced', source.includes("role: 'alert'") && source.includes("'aria-live': 'assertive'"))
check('skills feature injects slots, locale and rightbar', injects.includes(JSON.stringify(['slots', 'locale', 'sidebarRight'])))
check('registers a workspace context-menu target', /target:\s*'workspace'/.test(source))
check('opens a dedicated rightbar folder tab', /openTab\(FOLDER_KIND/.test(source) && /FOLDER_KIND\s*=\s*'local-suite-folder'/.test(source))
check('anchors the tab to the clicked folder path', /params:\s*\{\s*path,\s*title\s*\}/.test(source))
check('menu run passes the captured workspace target', /run:\s*\(\)\s*=>\s*showWorkspaceFiles\(target,\s*services\)/.test(source))
check('menu run takes no arguments', /run:\s*\(\)\s*=>\s*showWorkspaceFiles/.test(source))
const folderSection = source.slice(source.indexOf('function make_workspace_show_files'), source.indexOf('function WorkspaceArchives'))
check('folder preview never opens or switches a session', !folderSection.includes('uiWorkspace.openSession') && !folderSection.includes('uiWorkspace.openWorkspace') && !folderSection.includes('FILES_KIND'))
check('workspace archive option is scoped to one workspace and can restore', source.includes('archivedMenu:') && source.includes('showWorkspaceArchives(target, services)') && source.includes('sidebarRight.openTab(ARCHIVE_KIND') && source.includes('/api/local-suite/workspace-archives') && source.includes('ctx.uiWorkspace.openSession(session.id)') && source.includes('archivedMenuEnabled: value.archivedMenuEnabled !== false'))
check('registers the custom tab type', source.includes('sidebarRightTabs.register') && source.includes('name: \'sidebar.right.pane.tab\', key: FOLDER_ID') && source.includes("ctx.inject(['sidebarRightTabs']"))
check('lists the clicked folder through the host route', source.includes('/api/local-suite/folder-list?path=') && source.includes('encodeURIComponent(path)'))
check('folder icon uses the contextMenu.icon seat', source.includes("ctx.slots.inject('contextMenu.icon'"))
check('lists dot-prefixed entries by default', source.includes('showHidden: value.showHidden !== false') && source.includes('entry.name'))
check('folder settings contribute a section to the merged settings tab', source.includes("id: 'folder-tree'") && source.includes('suite.registerSettingsSection') && source.includes("id: 'folder-and-file'") && source.includes('function GroupedSettings'))
check('folder and file editing share one settings tab', source.includes("label: () => '文件夹与文件'") && !source.includes("id: 'file-editor',\n              order: 25") && source.includes("id: 'file-editor',\n              order: 20"))
check('registered settings sections render inside an error boundary', source.includes('tabId: section.id') && source.includes('h(SettingsTabBody, { tab: section })'))
check('folder rows bind the native DSH context menu', source.includes('props.useContextMenu') && source.includes('getTriggerProps(target') && source.includes("kind: entry.type === 'directory' ? 'directory' : 'file'") && source.includes('value: { sessionId, path: entryPath }'))
check('folder chat action is in both the row menu and the directory right-click menu', source.includes('function folderChatAction') && source.includes("id: 'addFolderToChat'") && source.includes("appearance: 'folder'") && source.includes("id: 'local-suite.folder-to-chat'") && source.includes("target: 'directory'") && source.includes("failureLabel: t('addToChatFailed')"))
check('folder chat action has an independent setting', source.includes('folderToChat: true') && source.includes("setting: 'folderToChat'") && source.includes('getSettings().folderToChat'))
check('folder chat action uses the @path folder grammar', source.includes('function folderMention') && source.includes('return /\\s/u.test(path)') && source.includes('appearance: \'folder\''))
check('current folder path is also a context-menu target', source.includes('currentDirectoryTarget') && source.includes('currentTriggerProps'))
check('folder chat action injects conversation and sessions', source.includes("inject: ['contextMenus', 'conversation', 'sessions', 'sidebarRight', 'slots', 'locale']"))
check('integrated settings owns the bundle config page', source.includes("key: 'dsh-local-suite'") && source.includes('本地工具：侧边栏'))
check('settings persist in localStorage', source.includes("const SETTINGS_KEY = 'dsh-local-suite:folder-tree:v1'") && source.includes('localStorage.setItem(SETTINGS_KEY'))
check('all folder settings are exposed', ['menuEnabled', 'archivedMenuEnabled', 'archivedScopeEnabled', 'folderToChat', 'showHidden', 'sort', 'maxEntries', 'showSize', 'compact', 'deleteEnabled'].every(key => source.includes(`setting: '${key}'`)))
check('single-workspace archived scope has a settings switch', source.includes('archivedScopeEnabled: true') && source.includes('archivedScopeEnabled: value.archivedScopeEnabled !== false') && source.includes("if (getSettings().archivedScopeEnabled) setArchivedScope(target, ctx)") && source.includes('if (!value) clearArchivedScope()'))
check('menu setting hides the workspace action', source.includes('.filter(() => getSettings().menuEnabled)'))
check('hidden-file setting filters dot entries', source.includes("!String(entry.name).startsWith('.')"))
check('sort setting has three implemented modes', ['folders-first', 'name-asc', 'name-desc'].every(mode => source.includes(`'${mode}'`)) && source.includes('function sortEntries'))
check('entry-limit setting slices the list', source.includes('sorted.slice(0, settings.maxEntries)'))
check('size setting renders formatted sizes', source.includes('formatSize(entry.size)') && source.includes('function formatSize'))
check('compact setting changes row padding', source.includes("settings.compact ? '1px 2px' : '4px 2px'"))
check('settings changes update open tree live', source.includes('useSyncExternalStore(subscribeSettings, getSettings, getSettings)'))
check('sidebar and rainbow keep their own tabs', ["id: 'sidebar'", 'id:`composer-rainbow`'].every(s => source.includes(s)))
check('sidebar settings can hide individual right-sidebar options', source.includes('hiddenRightbar: []') && source.includes('hiddenRightbar: stringList(value.hiddenRightbar)') && source.includes('function rightbarItems') && source.includes('data-sidebar-right-guide-entry') && source.includes('data-sidebar-right-tab') && source.includes("key: 'rightbar-list'") && source.includes("toggleHidden('hiddenRightbar', label, visible)") && source.includes('const hiddenRightbar = new Set(state.hiddenRightbar)'))
check('right-sidebar hide list shows localized titles instead of raw plugin keys', source.includes('const localeTitle = (namespace) =>') && source.includes("'meta.title', 'title', 'guide.title'") && source.includes('const isRawLabel = (value, key) =>') && source.includes('storedLabels.get(id) || item.label') && source.includes('hidden: items.rightbar\n          .filter((item) => current.hiddenRightbar.includes(item.label) || current.hiddenRightbar.includes(item.key))'))
check('right-sidebar guide titles come from sidebarRightTabs service', source.includes("exports.inject = ['slots', 'locale', 'sidebarRightTabs', 'contextMenus']") && source.includes('ctx.sidebarRightTabs?.guide?.()') && source.includes('typeof box.title === \'function\' ? String(box.title())'))
check('workspace right-click can hide a workspace through the sidebar tidy list', source.includes("id: 'local-suite.sidebar-tidy.hide-workspace'") && source.includes("target: 'workspace'") && source.includes("label: '隐藏工作区'") && source.includes('function hideWorkspaceFromMenu') && source.includes("toggleHidden('hiddenWorkspaces', name, false)") && source.includes("menus.notify('已隐藏工作区「' + name + '」', true, {") && source.includes("label: '撤销'") && source.includes("run: () => { toggleHidden('hiddenWorkspaces', name, true) }") && source.includes('HIDE_WORKSPACE_ICON_KEY'))
check('sidebar settings document the workspace hide shortcut', source.includes("key: 'workspaces-list'") && source.includes('也可以直接在左侧右键工作区 →「隐藏工作区」'))
check('blank new conversation renders every conversation.view directly', source.includes('function installBlankTabs(ctx)') && source.includes("id: 'local-suite.conversation-tabs.blank-tabs'") && source.includes('useEffect(() => installBlankTabs(ctx), [])') && source.includes("suite.getHiddenConversationTabs = () => state.hiddenTabs") && source.includes("document.querySelectorAll('[data-slot=\"conversation.header\"]')") && source.includes('data-ls-blank-tabs') && source.includes('const forwardToNativeTab = (container, tab) =>') && source.includes('pendingByContainer.set(container, tab)') && source.includes("let ReactDOMClient = {}") && source.includes("try { ReactDOMClient = require('react-dom/client') || {} } catch {}") && source.includes('class BlankViewBoundary extends React.Component') && source.includes("const VIEW_ATTR = 'data-ls-blank-view'") && source.includes('createBlankRoot(mountPoint)') && !source.includes('cloudpivot-workbench'))
check('@ candidate collapse has its own feature, settings and master switch', source.includes("features.push(['reference-collapse', make_reference_collapse])") && source.includes("'reference-collapse': 'referenceCollapse'") && source.includes("const REF_COLLAPSE_KEY = 'dsh-local-suite:reference-collapse:v1'") && source.includes("'referenceCollapse', '@ 候选折叠'") && source.includes("'data-local-suite-reference-collapse-settings': ''") && source.includes("'展开剩余 ' + (total - visible) + ' 项'") && source.includes('aria-activedescendant'))
check('@ candidate collapse never observes aria-activedescendant and has loop circuit breaker', source.includes('observer.observe(document.body, { childList: true, subtree: true })') && !source.includes("attributeFilter: ['aria-activedescendant']") && source.includes('MAX_RUNS_PER_WINDOW'))
check('DSH 0.4 duplicates removed while effort slider and market-expand stay', source.includes('make_effort_slider') && !source.includes('make_market_peek') && !source.includes('make_market_updater') && !source.includes('registerTodoDockShadow') && source.includes('id: "effort-slider",\n          order: 45,\n          label: () => "推理等级滑条"') && source.includes("id: 'market',\n            order: 50,\n            label: () => '插件市场'") && source.includes("id: 'market-expand',\n            tab: 'market'") && source.includes("'market-expand': 'marketExpand'"))
check('settings checkboxes use the shared pill switch', source.includes('function SuiteSwitch(props)') && source.includes("role: 'switch', 'aria-checked'") && source.includes('left: checked ? 15 : 2') && !source.includes("type: 'checkbox'"))
check('hidden menu rows hide before paint on DOM mutations', source.includes('const hideBeforePaint = () =>') && source.includes('observer = new MutationObserver(schedule)') && source.includes('schedule = () => {\n      hideBeforePaint()'))
check('archived menu scopes native archived rows to clicked workspace without folding', source.includes('function showSystemArchivedView(target, ctx)') && source.includes('if (showSystemArchivedView(target, services.ctx)) return') && source.includes("actions.setArchivedFilter('show')") && source.includes('[data-local-suite-archived-hidden] { display: none !important; }') && source.includes('function allowedArchivedIds(ctx)') && source.includes('workspace.sessionIds') && source.includes('archivedSessionIds') && !source.includes('actions.setGroupExpanded'))
check('archived menu toggles to hide archived', source.includes("hideArchivedMenu: '隐藏已归档'") && source.includes('function hideSystemArchivedView(ctx)') && source.includes("view.actions.setArchivedFilter('default')") && source.includes('showingArchived ? t(\'hideArchivedMenu\') : t(\'archivedMenu\')') && source.includes('...(filterStore ? [filterStore] : [])') && source.includes('clearArchivedScope()'))
check('refresh buttons give visible feedback', source.includes('function RefreshButton(props)') && source.includes('data-refresh-state') && source.includes("props.doneLabel || '已刷新'") && source.includes('@keyframes dst-refresh-pop') && (source.match(/(?:createElement|h)\(RefreshButton/g) || []).length >= 3)
const rainbowSection = source.slice(source.indexOf('function make_rainbow'), source.indexOf("features.push(['rainbow', make_rainbow])"))
check('rainbow settings no longer import Harness client primitives', !rainbowSection.includes('@deepseek-ai/dsh-client-ui-primitives') && rainbowSection.includes('i={Switch:SafeSwitch}') && rainbowSection.includes('function SafeSwitch'))
check('rainbow preferences keep their existing storage key', source.includes('dsh-ui-composer-rainbow.prefs'))
check('rainbow settings tolerate unavailable localStorage', source.includes('try{localStorage.setItem(m,JSON.stringify(e))}catch{}y(e)'))
check('rainbow chip choices expose pressed state', ['palette', 'side', 'flow'].every(key => source.includes(`'aria-pressed':t.${key}===n.value`)))
check('rainbow switch knob uses the theme switch-thumb token', source.includes('background:`var(--dsw-alias-switch-thumb)`') && source.includes(':`var(--dsw-alias-state-idle-primary)`'))
check('skills tab registers after connectors', source.includes("id: 'local-suite-skills'") && source.includes('order: 2'))
check('skills settings tab configures the feature only', source.includes("id: 'skills',") && source.includes('data-local-suite-skills-settings'))
check('skills feature has common management actions', ['skill-file', 'skill-save', 'skill-toggle', 'skill-delete', 'skill-create'].every(s => source.includes('/api/local-suite/' + s)))
check('skills feature supports search, filters, favorites and tags', source.includes('data-local-suite-skills-tab') && source.includes("filter === 'favorites'") && source.includes('meta.tags'))
check('skills tab can be disabled from settings', source.includes("setting: 'tabEnabled'") && source.includes('settings.tabEnabled'))
check('skills writes use custom modals and restore', source.includes('deleteTarget') && source.includes('restoreBackup') && !source.includes('askDuplicate'))
const skillsSection = source.slice(source.indexOf('function make_skills'), source.indexOf('function make_workspace_show_files'))
check('skill create root options include workspace names and no missing locale keys', source.includes('const workspace = parts[parts.length - 1] || cwd') && !skillsSection.includes('t(\'scopeCurrent\')'))
check('skills list shows discovery state and validation', source.includes('setComplete(') && source.includes('duplicateNames'))
check('skills add menu and marketplace view are wired', ["className: 'lsk-add-menu'", "t('fromMarket')", "t('manageRepos')", "'data-local-suite-skill-market': ''", "'/api/local-suite/skill-market-search'", "'/api/local-suite/skill-market-preview'", "'/api/local-suite/skill-market-install'"].every(s => source.includes(s)))
check('skills marketplace groups sources and offers normalized category filters', ["['zhAll', 'curated', 'mine']", 'marketCategory', 'lsk-preset-grid', 'openMarketPreview', 'confirmInstall', 'localStorage.getItem(REPOS_KEY)'].every(s => source.includes(s)))
check('skills carry project/global scope and current flag', ['scope:', 'sourceLabel'].every(s => source.includes(s)) && source.includes("classifySkillScope") === false && source.includes("skill.scope === 'project'") && source.includes('skill.current === true'))
check('skills tab can filter by scope', ["'scopeProject'", "'scopeGlobal'", 'setScopeFilter'].every(s => source.includes(s)))
check('skills scope chips are all / project / global with hints', ["['all', t('scopeAll')], ['project', t('scopeProject')], ['global', t('scopeGlobal')]", 'scopeChipTitle(value)', 'scopeHintProject', 'scopeHintGlobal'].every(s => source.includes(s)) && !source.includes('scopeOther'))
check('project skills always show their path', source.includes("(settings.showPath || skill.scope === 'project') && skill.path") && source.includes("'lsk-card-path' + (skill.scope === 'project' ? ' is-project' : '')"))
check('skills search includes scope labels', source.includes('...scopeWords') && source.includes("t('scopeProject')") && source.includes("t('scopeGlobal')"))
check('clear filters resets scope to all', source.includes("setScopeFilter('all')"))
check('skill load error is announced', source.includes("role: 'alert'") && source.includes("'aria-label': t('stateFilter')"))
check('scope badge has distinct current styling', source.includes('.lsk-pill-current {\n  border-color: var(--dsw-alias-border-l2);'))
check('skills tab surfaces the detected current project', source.includes('currentProject') && source.includes('t(\'currentProject\''))
check('skills settings include default scope', source.includes('defaultScope:') && source.includes("select('defaultScope'") && source.includes("['project', t('scopeProject')]"))
check('new skills default to a writable current project root', source.includes('function defaultSkillRoot') && source.includes("rootInfo.filter((root) => root.editable !== false)") && source.includes("writable.find((root) => root.current === true && root.scope === 'project')"))
check('skills tab uses the plugin-market header, sub-tabs, search, chips and card grid', ["className: 'lsk-head'", "className: 'lsk-subnav-tabs'", "className: 'lsk-search-row'", "className: 'lsk-chips'", "className: 'lsk-grid'"].every(s => source.includes(s)))
check('skills tab has a collapsible advanced filter panel', source.includes('filtersOpen') && source.includes("'aria-controls': 'lsk-advanced-filters'") && source.includes("t('filters')"))
check('skills cards show badges, clamped description and inline actions', ["className: 'lsk-card'", "className: 'lsk-card-tags'", "className: 'lsk-card-desc'", "className: 'lsk-card-foot'", '-webkit-line-clamp: 3'].every(s => source.includes(s)))
check('skills styles are injected once with theme tokens', source.includes('SKILLS_STYLE_ID') && source.includes('SKILLS_CSS') && source.includes("'skills: styles'"))
check('file editor contributes a document preview renderer without hijacking native previews', source.includes("id: EDITOR_ID") && source.includes("loading: 'renderer'") && source.includes("priority: 'builtin'") && !source.includes("priority: 'extension'"))
check('file editor settings are in integrated settings', source.includes("id: 'file-editor'") && source.includes('data-local-suite-file-editor-settings'))
check('file editor detects formats and validates JSON', source.includes('function detectType') && source.includes('JSON.parse(text)'))
check('file editor saves with version and backup controls', source.includes("'/api/local-suite/session-file-save'") && source.includes('backup: settings.backupOnSave'))
check('file editor adds an Edit button to the native preview toolbar and can switch back',
  source.includes('previewFirst: true') &&
  source.includes('previewFirst: value.previewFirst !== false') &&
  /useState\(\s*restored \? restored\.editing === true : \(manualEditor \|\| !settings\.previewFirst\),?\s*\)/.test(source) &&
  source.includes("'data-local-suite-file-preview': ''") &&
  source.includes("t('edit'), startEdit") &&
  source.includes("t('exitEdit'), stopEdit") &&
  source.includes("'data-local-suite-edit': ''") &&
  source.includes("t('backToPreview')") &&
  source.includes('props.actions?.selected?.(tabId, EDITOR_ID)') &&
  source.includes("props.actions?.selected?.(tabId, undefined)") &&
  source.includes("setting: 'previewFirst'"))

// folder create / rename / delete operations
check('folder ops settings key is exposed', source.includes("setting: 'opsEnabled'") && source.includes('opsEnabled: value.opsEnabled !== false'))
check('folder ops call the three host routes', ['folder-create', 'folder-rename', 'folder-delete'].every(name => source.includes(`'/api/local-suite/${name}'`)))
check('folder ops post JSON bodies', source.includes('async function postJson') && source.includes("method: 'POST'") && source.includes('JSON.stringify(body)'))
check('folder ops validate names client-side', source.includes('function validEntryName') && source.includes("if (/[\\u0000-\\u001f/\\\\]/u.test(name)) return false"))
check('top toolbar uses one New dropdown', source.includes("label: '＋ ' + t('new')") && source.includes("'aria-haspopup': 'menu'") && source.includes("id: 'new-file', label: t('newFile')") && source.includes("id: 'new-folder', label: t('newFolder')"))
check('each folder row uses one unified actions menu', source.includes("label: '⋯'") && source.includes("id: 'rename', label: t('rename')") && source.includes("id: 'delete', label: t('delete')") && source.includes('const chat = folderChatAction(ctx, sessionId, entryPath, t)'))
check('current folder chat action is in the top menu', source.includes("label: t('addCurrentFolderToChat')") && source.includes('folderChatAction(ctx, sessionId, path, t)'))
check('menu closes on outside click and Escape', source.includes("document.addEventListener('pointerdown', onPointerDown)") && source.includes("document.addEventListener('keydown', onKeyDown)") && source.includes("event.key === 'Escape'"))
check('folder ops use a shared modal dialog', source.includes('function EntryDialog') && source.includes('h(EntryDialog') && source.includes("role: 'dialog'") && source.includes("'aria-modal': 'true'"))
check('delete requires confirmation with the entry name', source.includes("mode === 'delete'") && source.includes("t('deleteConfirm', { name: initialName })"))
check('folder ops reload the tree after success', source.includes('setRevision((value) => value + 1)') && source.includes('}, [ctx, path, revision, treeVersion])'))
check('folder ops report localized success and failure', ['created', 'renamed', 'deleted'].every(k => source.includes(`t('${k}')`)) && ['createFailed', 'renameFailed', 'deleteFailed'].every(k => source.includes(k)))
check('folder ops are gated by the settings toggle', source.includes('settings.opsEnabled && state ===') && source.includes('if (busyRef.current || !settings.opsEnabled) return') && source.includes('if (busyRef.current || dialog === null) return'))

// right-click delete on directory and file targets
check('right-click delete has its own setting', source.includes('deleteEnabled: true') && source.includes('deleteEnabled: value.deleteEnabled !== false') && source.includes("key: 'deleteEnabled', setting: 'deleteEnabled'"))
check('right-click delete registers on both directory and file targets', ["id: 'local-suite.delete-directory'", "id: 'local-suite.delete-file'"].every(s => source.includes(s)) && source.includes('resolve: deleteResolve') && source.includes('target: \'file\''))
check('right-click delete is gated by its setting', source.includes('if (!getSettings().deleteEnabled) return []') && source.includes('const deleteResolve = (target) =>'))
check('right-click delete resolves an absolute path and a display name', source.includes('resolveFolderPath(sessionDirectoryOf(ctx, target.sessionId), target.path)') && source.includes("id: 'deleteEntry'") && source.includes('failureLabel: t(\'deleteMenuFailed\')') && source.includes('run: () => emitDelete({ path, name })'))
check('right-click delete uses a trash icon and danger styling', source.includes("const DELETE_ICON_KEY = 'local-suite-show-files.delete'") && source.includes('function TrashIcon') && source.includes('icon: { key: DELETE_ICON_KEY }') && source.includes('danger: true'))
check('right-click delete opens a confirmation dialog via a shell overlay', source.includes("id: 'local-suite.show-files.delete'") && source.includes('function DeleteOverlay') && source.includes('useSyncExternalStore(subscribeDelete, getDelete, getDelete)') && source.includes("h(EntryDialog, {\n        t, mode: 'delete'"))
check('right-click delete posts the absolute path then refreshes trees', source.includes('await postJson(DELETE_PATH, { path: request.path })') && source.includes('bumpTree()') && source.includes('emitDelete(null)') && source.includes('useSyncExternalStore(subscribeTree, getTreeRevision, getTreeRevision)'))

// Dark-mode regression: every UI colour must resolve through a DSH theme token.
const forbiddenStyles = [
  '--dsw-alias-bg-elevated', '--dsw-alias-bg-secondary', '--dsw-alias-bg-hover',
  '--dsw-alias-bg-body', '--dsw-alias-border,', '--ds-blue',
  'rgba(127,127,127,', "color: '#ff6b6b'",
  'var(--dsw-alias-border-l1, #', 'var(--dsw-alias-border-l2, #',
  'var(--dsw-alias-label-primary, inherit)', 'var(--dsw-alias-label-secondary, #',
  'var(--dsw-alias-label-tertiary, #', 'var(--dsw-alias-state-error-primary, #',
  'var(--dsw-alias-brand-primary, #',
]
const staleStyles = forbiddenStyles.filter(snippet => source.includes(snippet))
check('UI styles use only theme tokens, no light-only fallbacks', staleStyles.length === 0, staleStyles.join(', '))
check('selected segment uses a theme-aware surface', source.includes('.dst-seg button[aria-pressed="true"] { background: var(--dsw-alias-interactive-bg-hover-solid); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-soft); }'))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
