/**
 * Structural + runtime tests for the fourteen client halves of the local tools suite.
 * No browser or DSH required.
 *
 * Each component row ships its own client.js: domain assertions run against the
 * union of the fourteen sources through `has()`, while mounting order, `inject`
 * lists, hub wiring and dependency direction are asserted per package so a row
 * cannot silently absorb or drop another row's feature.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { loadCore, loadFeatureMounted } from './test-kit.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const packagesRoot = path.dirname(root)
const ROWS = [
  'dsh-local-suite', 'dsh-local-suite-sidebar', 'dsh-local-suite-session-move', 'dsh-local-suite-files',
  'dsh-local-suite-skills', 'dsh-local-suite-effort', 'dsh-local-suite-market', 'dsh-local-suite-archive',
  'dsh-local-suite-brief', 'dsh-local-suite-context', 'dsh-local-suite-prompt', 'dsh-local-suite-rewind',
  'dsh-local-suite-web-crawler', 'dsh-local-suite-notify-me',
]
const sources = Object.fromEntries(ROWS.map(pkg => [pkg, readFileSync(path.join(packagesRoot, pkg, 'client.js'), 'utf8')]))
const source = sources['dsh-local-suite']
const has = needle => Object.values(sources).some(text => text.includes(needle))
const sidebarSource = sources['dsh-local-suite-sidebar']
const filesSource = sources['dsh-local-suite-files']
const skillsSource = sources['dsh-local-suite-skills']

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

// ---- core runtime: exactly one child, hub exposed, clean services ----
check('core mounts exactly one child plugin (integrated-settings)', mounted.length === 1, String(mounted.length))
check('every child is a plugin object', mounted.every(p => p && typeof p.apply === 'function'))
check('integrated-settings child keeps its slots-only inject', JSON.stringify(mounted[0].inject) === JSON.stringify(['slots']))
check('core factory exposes the shared hub through provides', typeof loaded.provides['dsh-local-suite-hub'] === 'function')
const hubExports = loaded.provides['dsh-local-suite-hub']()
check('hub carries the shared settings state and switch APIs',
  ['suite', 'setSuiteSwitch', 'getSuiteSwitch', 'subscribeSuiteSwitches', 'SuiteSwitch', 'GroupedSettings', 'SettingsTabBoundary', 'SettingsTabBody', 'getDragSettings', 'getReferenceCollapse'].every(key => hubExports[key] !== undefined))

// ---- per-package runtime: each row mounts exactly its own children ----
const { hub } = loadCore()
const mountedByPkg = { 'dsh-local-suite': mounted }
for (const pkg of ROWS.slice(1)) mountedByPkg[pkg] = loadFeatureMounted(pkg, hub).mounted

const EXPECT_CHILDREN = {
  'dsh-local-suite': 1, 'dsh-local-suite-sidebar': 5, 'dsh-local-suite-session-move': 1,
  'dsh-local-suite-files': 2, 'dsh-local-suite-skills': 1, 'dsh-local-suite-effort': 1,
  'dsh-local-suite-market': 1, 'dsh-local-suite-archive': 1, 'dsh-local-suite-brief': 1,
  'dsh-local-suite-context': 1, 'dsh-local-suite-prompt': 1, 'dsh-local-suite-rewind': 1,
  'dsh-local-suite-web-crawler': 1, 'dsh-local-suite-notify-me': 1,
}
const EXPECT_INJECTS = {
  'dsh-local-suite': [['slots']],
  'dsh-local-suite-sidebar': [
    ['slots', 'locale', 'sidebarRightTabs', 'contextMenus'], [],
    ['slots', 'locale', 'conversation', 'sessions', 'uiConversation'],
    ['slots', 'locale'], ['slots', 'locale'],
  ],
  'dsh-local-suite-session-move': [['slots', 'locale', 'remote.commands', 'uiSession', 'sessions']],
  'dsh-local-suite-files': [
    ['contextMenus', 'conversation', 'sessions', 'sidebarRight', 'slots', 'locale'], ['slots', 'locale'],
  ],
  'dsh-local-suite-skills': [['slots', 'locale', 'sidebarRight']],
  'dsh-local-suite-effort': [['slots', 'sessions', 'modelDirectories', 'remote', 'remote.session']],
  'dsh-local-suite-market': [[]],
  'dsh-local-suite-archive': [['slots', 'sessions', 'workspaces', 'locale', 'remote', 'typert']],
  'dsh-local-suite-brief': [['slots', 'locale']],
  'dsh-local-suite-context': [['slots', 'locale']],
  'dsh-local-suite-prompt': [['slots', 'locale', 'remote', 'remote.session']],
  'dsh-local-suite-rewind': [['slots', 'sessions', 'locale', 'commandUi', 'configForms', 'remote', 'remote.commands']],
  'dsh-local-suite-web-crawler': [['slots', 'locale']],
  'dsh-local-suite-notify-me': [['sessions', 'locale', 'slots']],
}
const normInjects = lists => JSON.stringify(lists.map(list => [...(list ?? [])].sort()).sort())
for (const pkg of ROWS) {
  const children = mountedByPkg[pkg]
  check(`${pkg}: mounts exactly its own child plugins`, children.length === EXPECT_CHILDREN[pkg], String(children.length))
  check(`${pkg}: every child is a plugin object`, children.every(p => p && typeof p.apply === 'function'))
  check(`${pkg}: children keep their own inject lists`,
    normInjects(children.map(p => p.inject ?? null)) === normInjects(EXPECT_INJECTS[pkg]),
    normInjects(children.map(p => p.inject ?? null)))
  check(`${pkg}: no child depends on the retired betterSidebar service`,
    children.every(p => !JSON.stringify(p.inject ?? []).includes('betterSidebar')))
}
check('fourteen client halves mount nineteen child plugins in total',
  ROWS.reduce((total, pkg) => total + mountedByPkg[pkg].length, 0) === 19)
check('session-move keeps its own inject',
  mountedByPkg['dsh-local-suite-session-move'].some(p => JSON.stringify(p.inject) === JSON.stringify(['slots', 'locale', 'remote.commands', 'uiSession', 'sessions'])))
check('conversation tabs feature injects slots, locale, conversation, sessions and uiConversation',
  mountedByPkg['dsh-local-suite-sidebar'].some(p => JSON.stringify(p.inject) === JSON.stringify(['slots', 'locale', 'conversation', 'sessions', 'uiConversation'])))

// ---- wrapper shape and dependency direction ----
check('every client wrapper declares empty shared inject and mounts through ctx.plugin',
  ROWS.every(pkg => sources[pkg].includes('inject: []') && sources[pkg].includes('ctx.plugin(')))
check('every feature row resolves the hub from the core package while core itself does not',
  ROWS.slice(1).every(pkg => new RegExp("require\\(['\"]dsh-local-suite-hub['\"]\\)").test(sources[pkg]))
    && !/require\\(['\"]dsh-local-suite-hub['\"]\\)/.test(sources['dsh-local-suite']))
check('hub identifier appears exactly once in every client half',
  ROWS.every(pkg => (sources[pkg].match(/dsh-local-suite-hub/g) || []).length === 1))
check('core wrapper declares no shared dependencies of its own', JSON.stringify(api.inject ?? []) === JSON.stringify([]))
const coreManifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
check('core manifest depends on the thirteen component packages',
  Object.keys(coreManifest.dependencies ?? {}).filter(dep => dep.startsWith('dsh-local-suite-')).length === 13)
check('feature rows depend on core only and never on a sibling row', ROWS.slice(1).every(pkg => {
  const manifest = JSON.parse(readFileSync(path.join(packagesRoot, pkg, 'package.json'), 'utf8'))
  return manifest.dependencies['dsh-local-suite'] === coreManifest.version
    && !Object.keys(manifest.dependencies ?? {}).some(dep => dep.startsWith('dsh-local-suite-'))
}))
check('feature factories stay inline inside their owning package', (() => {
  const homes = {
    'dsh-local-suite': ['make_integrated_settings'],
    'dsh-local-suite-sidebar': ['make_sidebar_tidy', 'make_reference_collapse', 'make_conversation_tabs', 'make_entry_menu', 'make_rainbow'],
    'dsh-local-suite-session-move': ['make_session_move'],
    'dsh-local-suite-files': ['make_workspace_show_files', 'make_file_editor'],
    'dsh-local-suite-skills': ['make_skills'],
    'dsh-local-suite-effort': ['make_effort_slider'],
    'dsh-local-suite-market': ['make_market_expand'],
    'dsh-local-suite-archive': ['make_archive_manager'],
    'dsh-local-suite-brief': ['make_brief_sidebar'],
    'dsh-local-suite-context': ['make_billion_context'],
    'dsh-local-suite-prompt': ['make_prompt_rewriter'],
    'dsh-local-suite-rewind': ['make_rewind'],
    'dsh-local-suite-web-crawler': ['make_web_crawler'],
    'dsh-local-suite-notify-me': ['make_notify_me'],
  }
  const misplaced = []
  for (const [home, factories] of Object.entries(homes)) {
    for (const name of factories) {
      if (!sources[home].includes(`function ${name}(`)) misplaced.push(`${home} lost ${name}`)
      for (const other of ROWS) {
        if (other !== home && sources[other].includes(`function ${name}(`)) misplaced.push(`${name} leaked into ${other}`)
      }
    }
  }
  return misplaced.length === 0
})(), 'one factory per owning client.js')

check('feature factories are still inline', ['session-workspace-move', 'sidebar-tidy', 'dsh-ui-composer-rainbow', 'workspace-show-files', 'skills-manager', 'integrated-settings', 'file-editor', 'conversation-tabs', 'entry-menu'].every(s => has(s)))
check('entry menu settings persist in localStorage and default to hidden', has("const STORAGE_KEY = 'dsh-local-suite:entry-menu:v1'") && has('browse: source.browse === true, create: source.create === true') && has("window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))"))
check('entry menu wraps DSH entry-customization in all three More menus', ['sidebar.panellist.actions', 'conversation.session.header.views.actions', 'sidebar.right.tab.guide.actions'].every(s => has(`slot: '${s}'`)) && has("const ENTRY_ID = 'entry-customization'") && has('entry.component = LocalSuiteEntryMenu'))
check('entry menu filters the two footer actions by localized label', has("const installLabel = props.t('install')") && has("const createLabel = props.t('create')") && has('label === installLabel') && has('flags.browse === true') && has('label === createLabel') && has('flags.create === true'))
check('entry menu is a sidebar visibility section with six toggles and reset', has("id: 'entry-menu'") && has("tab: 'sidebar'") && has('data-local-suite-entry-menu-settings') && has("setting: 'entry-menu.' + region.id + '.browse'") && has("setting: 'entry-menu.' + region.id + '.create'") && has("'data-entry-menu-reset': ''") && has('nav: \'更多菜单\''))
check('sidebar plugin panels can default into More without being hidden', has("const PANEL_MORE_KEY = 'dsh-local-suite:panel-more:v1'") && has('function applyPanelMore(slots, onlyNew = false)') && has('injected.setPinned(panel.id, !wantMore)') && has("setting: 'panel-more.allMore'") && has("'data-panel-more-settings': ''") && has('entry-menu: panel more defaults'))
check('sidebar tab renders contributed settings sections', has('suite.GroupedSettings = GroupedSettings') && has("React.createElement(suite.GroupedSettings, { tab: 'sidebar' })"))
check('general tab collects small features while visibility toggles live in sidebar', has("id: 'general'") && has('function GeneralSettings') && has('function GeneralHints') && has('function SessionDragSettings') && has('data-local-suite-session-drag-settings') && has("tab: 'general',\n            order: 10") && has("label: () => '侧边栏与显隐'") && !has('registerSettingsTab({\n            id: \'session-move\'') && !has('registerSettingsTab({\n            id: \'entry-menu\''))
check('entry menu hides empty More triggers via html attributes', has('data-dsh-suite-hide-sidebar-more') && has('data-dsh-suite-hide-rightbar-more') && has('hasUnpinnedPanels(slots)') && has('otherActionEntries(slots, \'sidebar.right.tab.guide.actions\')'))
check('entry menu restores wrapped components on dispose', has('entry.component = record.original') && has('observer.disconnect()') && has('const wrapped = new WeakMap()'))
check('retired file-add-to-chat feature is absent', !has('file-add-to-chat') && !has('addFolderToChatFailed'))

const showFilesInject = ['contextMenus', 'conversation', 'sessions', 'sidebarRight', 'slots', 'locale']
const injectsOf = pkg => mountedByPkg[pkg].map(p => JSON.stringify(p.inject ?? null))
const hasInject = (pkg, list) => injectsOf(pkg).includes(JSON.stringify(list))
check('workspace-show-files injects the menu and rightbar services', hasInject('dsh-local-suite-files', showFilesInject))
check('integrated settings owns one section', hasInject('dsh-local-suite', ['slots']) && has("id: 'local-suite-settings'") && has('集成设置'))
check('settings capsules use a fixed order and fixed grid layout',
  source.includes('const SETTINGS_TAB_ORDER = [') &&
  ['general', 'sidebar', 'folder-and-file', 'web-crawler', 'skills', 'notify-me', 'prompt-enhance', 'rewind', 'brief-sidebar', 'billion-context', 'composer-rainbow', 'effort-slider', 'market', 'about-updated'].every(id => source.includes(`'${id}',`)) &&
  source.includes('String(a.id).localeCompare(String(b.id))') &&
  source.includes("'data-local-suite-settings-tabs': ''") &&
  source.includes("globalThis.__DSH_LOCAL_SUITE_SETTINGS_HUB__") &&
  source.includes("display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))'") &&
  source.includes("gridAutoRows: '26px', minHeight: 86, maxWidth: 554, gap: 4") &&
  !source.includes("flexWrap: 'wrap', gap: 4, paddingBottom: 8"))
check('notify-me no longer collides with skills on order 30',
  sources['dsh-local-suite-notify-me'].includes('order: 31') && sources['dsh-local-suite-skills'].includes('order: 30'))
check('each settings tab has an error boundary', has('class SettingsTabBoundary') && has('h(SettingsTabBoundary'))
check('settings tab render runs inside the error boundary', has('function SettingsTabBody') && has('h(SettingsTabBody, { tab: current })') && !has('h(SettingsTabBoundary, { key: current.id, tabId: current.id }, current.render({}))'))
check('settings tab crashes are logged for diagnosis', has('componentDidCatch(error, info)'))
check('settings tab error fallback is announced', has("role: 'alert'") && has("'aria-live': 'assertive'"))
check('skills feature injects slots, locale and rightbar', hasInject('dsh-local-suite-skills', ['slots', 'locale', 'sidebarRight']))
check('registers a workspace context-menu target', /target:\s*'workspace'/.test(filesSource))
check('opens a dedicated rightbar folder tab', /openTab\(FOLDER_KIND/.test(filesSource) && /FOLDER_KIND\s*=\s*'local-suite-folder'/.test(filesSource))
check('anchors the tab to the clicked folder path', /params:\s*\{\s*path,\s*title\s*\}/.test(filesSource))
check('menu run passes the captured workspace target', /run:\s*\(\)\s*=>\s*showWorkspaceFiles\(target,\s*services\)/.test(filesSource))
check('menu run takes no arguments', /run:\s*\(\)\s*=>\s*showWorkspaceFiles/.test(filesSource))
const folderRegion = filesSource.indexOf('function WorkspaceArchives')
const folderSection = filesSource.slice(filesSource.indexOf('function make_workspace_show_files'), folderRegion)
check('folder preview never opens or switches a session',
  folderRegion > 0 && !folderSection.includes('uiWorkspace.openSession') && !folderSection.includes('uiWorkspace.openWorkspace') && !folderSection.includes('FILES_KIND'))
check('workspace archive option is scoped to one workspace and can restore', has('archivedMenu:') && has('showWorkspaceArchives(target, services)') && has('sidebarRight.openTab(ARCHIVE_KIND') && has('/api/local-suite/workspace-archives') && has('ctx.uiWorkspace.openSession(session.id)') && has('archivedMenuEnabled: value.archivedMenuEnabled !== false'))
check('registers the custom tab type', has('sidebarRightTabs.register') && has('name: \'sidebar.right.pane.tab\', key: FOLDER_ID') && has("ctx.inject(['sidebarRightTabs']"))
check('lists the clicked folder through the host route', has('/api/local-suite/folder-list?path=') && has('encodeURIComponent(path)'))
check('folder icon uses the contextMenu.icon seat', has("ctx.slots.inject('contextMenu.icon'"))
check('lists dot-prefixed entries by default', has('showHidden: value.showHidden !== false') && has('entry.name'))
check('folder settings contribute a section to the merged settings tab', has("id: 'folder-tree'") && has('suite.registerSettingsSection') && has("id: 'folder-and-file'") && has('function GroupedSettings'))
check('folder and file editing share one settings tab', has("label: () => '文件夹与文件'") && !has("id: 'file-editor',\n              order: 25") && has("id: 'file-editor',\n              order: 20"))
check('registered settings sections render inside an error boundary', has('tabId: section.id') && has('h(SettingsTabBody, { tab: section })'))
check('folder rows bind the native DSH context menu', has('props.useContextMenu') && has('getTriggerProps(target') && has("kind: entry.type === 'directory' ? 'directory' : 'file'") && has('value: { sessionId, path: entryPath }'))
check('folder chat action is in both the row menu and the directory right-click menu', has('function folderChatAction') && has("id: 'addFolderToChat'") && has("appearance: 'folder'") && has("id: 'local-suite.folder-to-chat'") && has("target: 'directory'") && has("failureLabel: t('addToChatFailed')"))
check('folder chat action has an independent setting', has('folderToChat: true') && has("setting: 'folderToChat'") && has('getSettings().folderToChat'))
check('folder chat action uses the @path folder grammar', has('function folderMention') && has('return /\\s/u.test(path)') && has('appearance: \'folder\''))
check('current folder path is also a context-menu target', has('currentDirectoryTarget') && has('currentTriggerProps'))
check('folder chat action injects conversation and sessions', has("inject: ['contextMenus', 'conversation', 'sessions', 'sidebarRight', 'slots', 'locale']"))
check('integrated settings owns the bundle config page', has("key: 'dsh-local-suite'") && has('本地工具：侧边栏'))
check('settings persist in localStorage', has("const SETTINGS_KEY = 'dsh-local-suite:folder-tree:v1'") && has('localStorage.setItem(SETTINGS_KEY'))
check('all folder settings are exposed', ['menuEnabled', 'archivedMenuEnabled', 'archivedScopeEnabled', 'folderToChat', 'showHidden', 'sort', 'maxEntries', 'showSize', 'compact', 'deleteEnabled'].every(key => has(`setting: '${key}'`)))
check('single-workspace archived scope has a settings switch', has('archivedScopeEnabled: true') && has('archivedScopeEnabled: value.archivedScopeEnabled !== false') && has("if (getSettings().archivedScopeEnabled) setArchivedScope(target, ctx)") && has('if (!value) clearArchivedScope()'))
check('menu setting hides the workspace action', has('.filter(() => getSettings().menuEnabled)'))
check('hidden-file setting filters dot entries', has("!String(entry.name).startsWith('.')"))
check('sort setting has three implemented modes', ['folders-first', 'name-asc', 'name-desc'].every(mode => has(`'${mode}'`)) && has('function sortEntries'))
check('entry-limit setting slices the list', has('sorted.slice(0, settings.maxEntries)'))
check('size setting renders formatted sizes', has('formatSize(entry.size)') && has('function formatSize'))
check('compact setting changes row padding', has("settings.compact ? '1px 2px' : '4px 2px'"))
check('settings changes update open tree live', has('useSyncExternalStore(subscribeSettings, getSettings, getSettings)'))
check('sidebar and rainbow keep their own tabs', ["id: 'sidebar'", 'id:`composer-rainbow`'].every(s => has(s)))
check('sidebar settings can hide individual right-sidebar options', has('hiddenRightbar: []') && has('hiddenRightbar: stringList(value.hiddenRightbar)') && has('function rightbarItems') && has('data-sidebar-right-guide-entry') && has('data-sidebar-right-tab') && has("key: 'rightbar-list'") && has("toggleHidden('hiddenRightbar', label, visible)") && has('const hiddenRightbar = new Set(state.hiddenRightbar)'))
check('hiding right-sidebar guide cards also hides their flex wrapper so no blank gap remains', has("rules.push('[data-sidebar-right-guide] > *:has(' + selector + '){display:none!important}')") && has("rules.push('[data-dockkit-tab]:has(' + selector + '){display:none!important}')") && has('const pushRightbarHide = (item) =>'))
check('session overflow button expands all sessions in one click instead of 5 at a time', has('function setupSessionExpandAll(ctx)') && has('const MAX_STEPS = 600') && has('button[data-row-key^="overflow:"]') && has("current.getAttribute('aria-expanded') === 'true'") && has('const disposeExpandAll = setupSessionExpandAll(ctx)') && has('disposeExpandAll()'))
check('expanding sessions also reveals archived conversations of that workspace', has('const revealArchived = (groupKey, label) =>') && has("view.actions.setArchivedFilter('show')") && has('const archivedIdsOfWorkspace = (groupKey, label) =>') && has('data-local-suite-archived-hidden') && has('const openArchivedTab = (groupKey, label) =>') && has("ctx.sidebarRight.openTab('local-suite-workspace-archives'") && has('[data-row-key^="session:"][aria-description]:not([data-local-suite-archived-hidden])'))
check('session overflow button is never treated as a hideable workspace', has('function isOverflowRow(row)') && has('!isOverflowRow(row) && hiddenWorkspaces.has(rowLabel(row))') && has('if (isSessionRow(row) || isOverflowRow(row)) continue') && has('/^(展开|收起)(?:其余)?\\s*\\d+\\s*个会话$/') && has('hiddenWorkspaces: stringList(value.hiddenWorkspaces).filter((label) => !isUtilityLabel(label))'))
check('sidebar footer quick buttons are switch-controlled and off by default', has('showFooter: false') && has('showFooter: value.showFooter === true') && has("body.setAttribute('data-dst-footer', state.showFooter ? 'on' : 'off')") && has('body[data-dst-footer="off"] .dst-foot { display: none !important; }') && has("label: '在侧边栏底部显示「工作区 / 插件 / 标签」快捷按钮'") && has('showFooter: false,\n            })'))
check('right-sidebar hide list shows localized titles instead of raw plugin keys', has('const localeTitle = (namespace) =>') && has("'meta.title', 'title', 'guide.title'") && has('const isRawLabel = (value, key) =>') && has('storedLabels.get(id) || item.label') && has('hidden: items.rightbar\n          .filter((item) => current.hiddenRightbar.includes(item.label) || current.hiddenRightbar.includes(item.key))'))
check('right-sidebar guide titles come from sidebarRightTabs service', has("exports.inject = ['slots', 'locale', 'sidebarRightTabs', 'contextMenus']") && has('ctx.sidebarRightTabs?.guide?.()') && has('typeof box.title === \'function\' ? String(box.title())'))
check('workspace right-click can hide a workspace through the sidebar tidy list', has("id: 'local-suite.sidebar-tidy.hide-workspace'") && has("target: 'workspace'") && has("label: '隐藏工作区'") && has('function hideWorkspaceFromMenu') && has("toggleHidden('hiddenWorkspaces', name, false)") && has("menus.notify('已隐藏工作区「' + name + '」', true, {") && has("label: '撤销'") && has("run: () => { toggleHidden('hiddenWorkspaces', name, true) }") && has('HIDE_WORKSPACE_ICON_KEY'))
check('sidebar settings document the workspace hide shortcut', has("key: 'workspaces-list'") && has('也可以直接在左侧右键工作区 →「隐藏工作区」'))
check('blank new conversation renders every conversation.view directly', has('function installBlankTabs(ctx)') && has("id: 'local-suite.conversation-tabs.blank-tabs'") && has('useEffect(() => installBlankTabs(ctx), [])') && has("suite.getHiddenConversationTabs = () => state.hiddenTabs") && has("document.querySelectorAll('[data-slot=\"conversation.header\"]')") && has('data-ls-blank-tabs') && has('const forwardToNativeTab = (container, tab) =>') && has('pendingByContainer.set(container, tab)') && has("let ReactDOMClient = {}") && has("try { ReactDOMClient = require('react-dom/client') || {} } catch {}") && has('class BlankViewBoundary extends React.Component') && has("const VIEW_ATTR = 'data-ls-blank-view'") && has('createBlankRoot(mountPoint)') && !has('cloudpivot-workbench'))
check('@ candidate collapse has its own feature, settings and master switch', has('// ---- feature: reference-collapse ----') && has("mountGated('reference-collapse', make_reference_collapse, 'referenceCollapse')") && has("const REF_COLLAPSE_KEY = 'dsh-local-suite:reference-collapse:v1'") && has("'referenceCollapse', '@ 候选折叠'") && has("'data-local-suite-reference-collapse-settings': ''") && has("'展开剩余 ' + (total - visible) + ' 项'") && has('aria-activedescendant'))
check('@ candidate collapse never observes aria-activedescendant and has loop circuit breaker', has('observer.observe(document.body, { childList: true, subtree: true })') && !has("attributeFilter: ['aria-activedescendant']") && has('MAX_RUNS_PER_WINDOW'))
check('DSH 0.4 duplicates removed while effort slider and market-expand stay', has('make_effort_slider') && !has('make_market_peek') && !has('make_market_updater') && !has('registerTodoDockShadow') && has('id: "effort-slider",\n          order: 45,\n          label: () => "推理等级滑条"') && has("id: 'market',\n            order: 50,\n            label: () => '插件市场'") && has("id: 'market-expand',\n            tab: 'market'") && has("mountGated('market-expand', make_market_expand, 'marketExpand')"))
check('settings switches match the native DSH Switch tokens', has('function SuiteSwitch(props)') && has("role: 'switch', 'aria-checked'") && has("transform: checked ? 'translateX(16px)' : 'translateX(0)'") && has('var(--dsw-alias-switch-thumb)') && has('var(--dsw-alias-label-primary-foreground)') && !has("type: 'checkbox'"))
check('hidden menu rows hide before paint on DOM mutations', has('const hideBeforePaint = () =>') && has('observer = new MutationObserver(schedule)') && has('schedule = () => {\n      hideBeforePaint()'))
check('archived menu scopes native archived rows to clicked workspace without folding', has('function showSystemArchivedView(target, ctx)') && has('if (showSystemArchivedView(target, services.ctx)) return') && has("actions.setArchivedFilter('show')") && has('[data-local-suite-archived-hidden] { display: none !important; }') && has('function allowedArchivedIds(ctx)') && has('workspace.sessionIds') && has('archivedSessionIds') && !has('actions.setGroupExpanded'))
check('archived menu toggles to hide archived', has("hideArchivedMenu: '隐藏已归档'") && has('function hideSystemArchivedView(ctx)') && has("view.actions.setArchivedFilter('default')") && has('showingArchived ? t(\'hideArchivedMenu\') : t(\'archivedMenu\')') && has('...(filterStore ? [filterStore] : [])') && has('clearArchivedScope()'))
check('refresh buttons give visible feedback', has('function RefreshButton(props)') && has('data-refresh-state') && has("props.doneLabel || '已刷新'") && has('@keyframes dst-refresh-pop') && (ROWS.reduce((total, pkg) => total + (sources[pkg].match(/\bRefreshButton\(/g) || []).length, 0) >= 2))
const rainbowSection = sidebarSource.slice(sidebarSource.indexOf('function make_rainbow'))
check('rainbow settings no longer import Harness client primitives', !rainbowSection.includes('@deepseek-ai/dsh-client-ui-primitives') && rainbowSection.includes('i={Switch:SafeSwitch}') && rainbowSection.includes('function SafeSwitch'))
check('rainbow preferences keep their existing storage key', has('dsh-ui-composer-rainbow.prefs'))
check('rainbow settings tolerate unavailable localStorage', has('try{localStorage.setItem(m,JSON.stringify(e))}catch{}y(e)'))
check('rainbow chip choices expose pressed state', ['palette', 'side', 'flow'].every(key => has(`'aria-pressed':t.${key}===n.value`)))
check('rainbow switch knob uses the theme switch-thumb token', has('background:`var(--dsw-alias-switch-thumb)`') && has(':`var(--dsw-alias-state-idle-primary)`'))
check('skills tab registers after connectors', has("id: 'local-suite-skills'") && has('order: 2'))
check('skills settings tab configures the feature only', has("id: 'skills',") && has('data-local-suite-skills-settings'))
check('skills feature has common management actions', ['skill-file', 'skill-save', 'skill-toggle', 'skill-delete', 'skill-create'].every(s => has('/api/local-suite/' + s)))
check('skills feature supports search, filters, favorites and tags', has('data-local-suite-skills-tab') && has("filter === 'favorites'") && has('meta.tags'))
check('skills tab can be disabled from settings', has("setting: 'tabEnabled'") && has('settings.tabEnabled'))
check('skills writes use custom modals and restore', has('deleteTarget') && has('restoreBackup') && !has('askDuplicate'))
const skillsSection = skillsSource.slice(skillsSource.indexOf('function make_skills'))
check('skill create root options include workspace names and no missing locale keys', has('const workspace = parts[parts.length - 1] || cwd') && !skillsSection.includes('t(\'scopeCurrent\')'))
check('skills list shows discovery state and validation', has('setComplete(') && has('duplicateNames'))
check('skills add menu and marketplace view are wired', ["className: 'lsk-add-menu'", "t('fromMarket')", "t('manageRepos')", "'data-local-suite-skill-market': ''", "'/api/local-suite/skill-market-search'", "'/api/local-suite/skill-market-preview'", "'/api/local-suite/skill-market-install'"].every(s => has(s)))
check('skills marketplace groups sources and offers normalized category filters', ["['zhAll', 'curated', 'mine']", 'marketCategory', 'lsk-preset-grid', 'openMarketPreview', 'confirmInstall', 'localStorage.getItem(REPOS_KEY)'].every(s => has(s)))
check('skills carry project/global scope and current flag', ['scope:', 'sourceLabel'].every(s => has(s)) && has("classifySkillScope") === false && has("skill.scope === 'project'") && has('skill.current === true'))
check('skills tab can filter by scope', ["'scopeProject'", "'scopeGlobal'", 'setScopeFilter'].every(s => has(s)))
check('skills scope chips are all / project / global with hints', ["['all', t('scopeAll')], ['project', t('scopeProject')], ['global', t('scopeGlobal')]", 'scopeChipTitle(value)', 'scopeHintProject', 'scopeHintGlobal'].every(s => has(s)) && !has('scopeOther'))
check('project skills always show their path', has("(settings.showPath || skill.scope === 'project') && skill.path") && has("'lsk-card-path' + (skill.scope === 'project' ? ' is-project' : '')"))
check('skills search includes scope labels', has('...scopeWords') && has("t('scopeProject')") && has("t('scopeGlobal')"))
check('clear filters resets scope to all', has("setScopeFilter('all')"))
check('skill load error is announced', has("role: 'alert'") && has("'aria-label': t('stateFilter')"))
check('scope badge has distinct current styling', has('.lsk-pill-current {\n  border-color: var(--dsw-alias-border-l2);'))
check('skills tab surfaces the detected current project', has('currentProject') && has('t(\'currentProject\''))
check('skills settings include default scope', has('defaultScope:') && has("select('defaultScope'") && has("['project', t('scopeProject')]"))
check('new skills default to a writable current project root', has('function defaultSkillRoot') && has("rootInfo.filter((root) => root.editable !== false)") && has("writable.find((root) => root.current === true && root.scope === 'project')"))
check('skills tab uses the plugin-market header, sub-tabs, search, chips and card grid', ["className: 'lsk-head'", "className: 'lsk-subnav-tabs'", "className: 'lsk-search-row'", "className: 'lsk-chips'", "className: 'lsk-grid'"].every(s => has(s)))
check('skills tab has a collapsible advanced filter panel', has('filtersOpen') && has("'aria-controls': 'lsk-advanced-filters'") && has("t('filters')"))
check('skills cards show badges, clamped description and inline actions', ["className: 'lsk-card'", "className: 'lsk-card-tags'", "className: 'lsk-card-desc'", "className: 'lsk-card-foot'", '-webkit-line-clamp: 3'].every(s => has(s)))
check('skills styles are injected once with theme tokens', has('SKILLS_STYLE_ID') && has('SKILLS_CSS') && has("'skills: styles'"))
check('file editor contributes a document preview renderer without hijacking native previews', has("id: EDITOR_ID") && has("loading: 'renderer'") && has("priority: 'builtin'") && !has("priority: 'extension'"))
check('file editor settings are in integrated settings', has("id: 'file-editor'") && has('data-local-suite-file-editor-settings'))
check('file editor detects formats and validates JSON', has('function detectType') && has('JSON.parse(text)'))
check('file editor saves with version and backup controls', has("'/api/local-suite/session-file-save'") && has('backup: settings.backupOnSave'))
check('file editor adds an Edit button to the native preview toolbar and can switch back',
  has('previewFirst: true') &&
  has('previewFirst: value.previewFirst !== false') &&
  /useState\(\s*restored \? restored\.editing === true : \(manualEditor \|\| !settings\.previewFirst\),?\s*\)/.test(filesSource) &&
  has("'data-local-suite-file-preview': ''") &&
  has("t('edit'), startEdit") &&
  has("t('exitEdit'), stopEdit") &&
  has("'data-local-suite-edit': ''") &&
  has("t('backToPreview')") &&
  has('props.actions?.selected?.(tabId, EDITOR_ID)') &&
  has("props.actions?.selected?.(tabId, undefined)") &&
  has("setting: 'previewFirst'"))

// folder create / rename / delete operations
check('folder ops settings key is exposed', has("setting: 'opsEnabled'") && has('opsEnabled: value.opsEnabled !== false'))
check('folder ops call the three host routes', ['folder-create', 'folder-rename', 'folder-delete'].every(name => has(`'/api/local-suite/${name}'`)))
check('folder ops post JSON bodies', has('async function postJson') && has("method: 'POST'") && has('JSON.stringify(body)'))
check('folder ops validate names client-side', has('function validEntryName') && has("if (/[\\u0000-\\u001f/\\\\]/u.test(name)) return false"))
check('top toolbar uses one New dropdown', has("label: '＋ ' + t('new')") && has("'aria-haspopup': 'menu'") && has("id: 'new-file', label: t('newFile')") && has("id: 'new-folder', label: t('newFolder')"))
check('each folder row uses one unified actions menu', has("label: '⋯'") && has("id: 'rename', label: t('rename')") && has("id: 'delete', label: t('delete')") && has('const chat = folderChatAction(ctx, sessionId, entryPath, t)'))
check('current folder chat action is in the top menu', has("label: t('addCurrentFolderToChat')") && has('folderChatAction(ctx, sessionId, path, t)'))
check('menu closes on outside click and Escape', has("document.addEventListener('pointerdown', onPointerDown)") && has("document.addEventListener('keydown', onKeyDown)") && has("event.key === 'Escape'"))
check('folder ops use a shared modal dialog', has('function EntryDialog') && has('h(EntryDialog') && has("role: 'dialog'") && has("'aria-modal': 'true'"))
check('delete requires confirmation with the entry name', has("mode === 'delete'") && has("t('deleteConfirm', { name: initialName })"))
check('folder ops reload the tree after success', has('setRevision((value) => value + 1)') && has('}, [ctx, path, revision, treeVersion])'))
check('folder ops report localized success and failure', ['created', 'renamed', 'deleted'].every(k => has(`t('${k}')`)) && ['createFailed', 'renameFailed', 'deleteFailed'].every(k => has(k)))
check('folder ops are gated by the settings toggle', has('settings.opsEnabled && state ===') && has('if (busyRef.current || !settings.opsEnabled) return') && has('if (busyRef.current || dialog === null) return'))

// right-click delete on directory and file targets
check('right-click delete has its own setting', has('deleteEnabled: true') && has('deleteEnabled: value.deleteEnabled !== false') && has("key: 'deleteEnabled', setting: 'deleteEnabled'"))
check('right-click delete registers on both directory and file targets', ["id: 'local-suite.delete-directory'", "id: 'local-suite.delete-file'"].every(s => has(s)) && has('resolve: deleteResolve') && has('target: \'file\''))
check('right-click delete is gated by its setting', has('if (!getSettings().deleteEnabled) return []') && has('const deleteResolve = (target) =>'))
check('right-click delete resolves an absolute path and a display name', has('resolveFolderPath(sessionDirectoryOf(ctx, target.sessionId), target.path)') && has("id: 'deleteEntry'") && has('failureLabel: t(\'deleteMenuFailed\')') && has('run: () => emitDelete({ path, name })'))
check('right-click delete uses a trash icon and danger styling', has("const DELETE_ICON_KEY = 'local-suite-show-files.delete'") && has('function TrashIcon') && has('icon: { key: DELETE_ICON_KEY }') && has('danger: true'))
check('right-click delete opens a confirmation dialog via a shell overlay', has("id: 'local-suite.show-files.delete'") && has('function DeleteOverlay') && has('useSyncExternalStore(subscribeDelete, getDelete, getDelete)') && has("h(EntryDialog, {\n        t, mode: 'delete'"))
check('right-click delete posts the absolute path then refreshes trees', has('await postJson(DELETE_PATH, { path: request.path })') && has('bumpTree()') && has('emitDelete(null)') && has('useSyncExternalStore(subscribeTree, getTreeRevision, getTreeRevision)'))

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
const staleStyles = forbiddenStyles.filter(snippet => has(snippet))
check('UI styles use only theme tokens, no light-only fallbacks', staleStyles.length === 0, staleStyles.join(', '))
check('selected segment uses a theme-aware surface', has('.dst-seg button[aria-pressed="true"] { background: var(--dsw-alias-interactive-bg-hover-solid); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-soft); }'))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
