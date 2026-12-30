/**
 * 生成 dsh-local-suite 拆分前原有 12 个按功能域拆分的独立子包（网络收藏是之后迁入的第 13 个组件，不由本脚本产出）。
 * 源文件：scripts/client.orig.js（拆分前的单一 client.js 快照）与 packages/dsh-local-suite/。
 * 只适用于拆分前的 12 个组件；网络收藏迁入后，脚本会拒绝重跑，避免覆盖手工接线。
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SUITE = path.join(ROOT, 'packages', 'dsh-local-suite')
// 宿主模块的单一真源：生成器只从快照目录读取可复制资产，保证幂等可重跑。
const SRC = path.join(ROOT, 'scripts', 'orig-suite')
const ORIG = readFileSync(path.join(ROOT, 'scripts', 'client.orig.js'), 'utf8')
const LINES = ORIG.split('\n')
const VERSION = JSON.parse(readFileSync(path.join(SUITE, 'package.json'), 'utf8')).version

// 网络收藏与消息提醒组件在拆分之后迁入，不是该生成器的产物；重跑生成器会重建核心包的
// cordis.patch.yml / package.json / client.js 并丢掉它们的组件行、总开关与依赖。
for (const [dir, name, doc] of [
  ['dsh-local-suite-web-crawler', '网络收藏', '网络收藏并入本地工具合集'],
  ['dsh-local-suite-notify-me', '消息提醒', '消息提醒并入本地工具合集'],
]) {
  if (existsSync(path.join(ROOT, 'packages', dir))) {
    throw new Error(`[split-suite] 检测到已并入的${name}组件（packages/${dir}）：本生成器只覆盖原有十二个组件，重跑会移除核心包中的${name}组件行、总开关与依赖。请先阅读 docs/更新记录.md 的「${doc}」。`)
  }
}

const GATED = {
  'sidebar-tidy': 'visibility',
  'entry-menu': 'visibility',
  'conversation-tabs': 'conversationTabs',
  'file-editor': 'fileEditor',
  'skills-manager': 'skills',
  'effort-slider': 'effortSlider',
  'reference-collapse': 'referenceCollapse',
  'market-expand': 'marketExpand',
  'archive-manager': 'archiveManager',
  'brief-sidebar': 'briefSidebar',
  'billion-context': 'billionContext',
  'prompt-rewriter': 'promptEnhance',
  'rewind': 'rewind',
}

const COMPONENTS = [
  {
    row: 'local-suite', pkg: 'dsh-local-suite',
    zh: '本地工具合集 · 核心', en: 'Local Tools Suite · Core',
    zhDesc: '本地工具合集的集成设置中枢、上游更新提醒与共享状态，其他本地工具组件依赖本组件。',
    enDesc: 'Integrated settings hub, upstream update notices and shared state for the local tools suite; required by the other local tool components.',
    features: ['integrated-settings'],
    host: [['upstream-monitor', 'host-upstream-monitor.js']],
    assets: ['host-common.js'],
    core: true,
  },
  {
    row: 'local-suite-sidebar', pkg: 'dsh-local-suite-sidebar',
    zh: '本地工具 · 侧边栏与界面', en: 'Local Tools · Sidebar & Interface',
    zhDesc: '侧边栏整理、@ 候选折叠、对话标签页改名排序、更多菜单精简与彩虹输入框边框。',
    enDesc: 'Sidebar tidy, @ mention candidate collapse, conversation tab renaming and reordering, More-menu cleanup and rainbow composer border.',
    features: ['sidebar-tidy', 'reference-collapse', 'conversation-tabs', 'entry-menu', 'rainbow'],
    host: [], assets: [],
    tests: ['tests/hide-workspace.mjs', 'tests/reference-collapse.mjs', 'tests/conversation-tabs.mjs', 'tests/blank-header-tabs.mjs', 'tests/entry-menu.mjs'],
  },
  {
    row: 'local-suite-session-move', pkg: 'dsh-local-suite-session-move',
    zh: '本地工具 · 会话跨工作区移动', en: 'Local Tools · Cross-Workspace Session Move',
    zhDesc: '左侧会话行拖动手柄直接跨工作区移动会话，提供 session_move 工具与 /session-move 命令。',
    enDesc: 'Drag sessions across workspaces from the sidebar, with the session_move tool and /session-move command.',
    features: ['session-move'],
    host: [['session-move', 'host-session-move.js']],
    assets: ['host-common.js'],
    tests: ['tests/host-session-move.mjs'],
  },
  {
    row: 'local-suite-files', pkg: 'dsh-local-suite-files',
    zh: '本地工具 · 文件夹与文件编辑', en: 'Local Tools · Folders & File Editing',
    zhDesc: '工作区文件夹预览与新建/重命名/删除、添加文件夹到对话、当前工作区归档对话、原生格式预览与可编辑文件。',
    enDesc: 'Workspace folder preview and file operations, add folder to conversation, workspace archived sessions, native preview and editable files.',
    features: ['workspace-show-files', 'file-editor'],
    host: [
      ['folder-list', 'host-folder-list.js'],
      ['folder-ops', 'host-folder-ops.js'],
      ['archived-sessions', 'host-archived-sessions.js'],
      ['file-editor', 'host-file-editor.js'],
    ],
    assets: ['host-common.js', 'live-fs.js'],
    tests: ['tests/live-fs.mjs', 'tests/apply-smoke.mjs', 'tests/host-folder-list.mjs', 'tests/host-folder-ops.mjs', 'tests/host-file-editor.mjs', 'tests/host-archived-sessions.mjs'],
  },
  {
    row: 'local-suite-skills', pkg: 'dsh-local-suite-skills',
    zh: '本地工具 · 技能管理与技能市场', en: 'Local Tools · Skill Manager & Market',
    zhDesc: '插件页「技能」标签、会话框技能选择器、本地技能读写与技能市场一键安装。',
    enDesc: 'Skills tab in Plugins, composer skill picker, local skill management and one-click skill market install.',
    features: ['skills-manager'],
    host: [
      ['skill-manager', 'host-skill-manager.js'],
      ['skill-market', 'host-skill-market.js'],
    ],
    assets: ['host-common.js', 'skill-catalog.json'],
    tests: ['tests/host-skill-manager.mjs', 'tests/host-skill-market.mjs', 'tests/composer-skills.mjs', 'tests/skills-render.mjs', 'tests/skill-market-e2e.mjs'],
  },
  {
    row: 'local-suite-effort', pkg: 'dsh-local-suite-effort',
    zh: '本地工具 · 推理等级滑条', en: 'Local Tools · Reasoning Effort Slider',
    zhDesc: '模型菜单中的连续推理等级滑条与右键手感、功能、外观设置。',
    enDesc: 'Continuous reasoning effort slider in the model menu with right-click feel, behavior and appearance settings.',
    features: ['effort-slider'],
    host: [], assets: [],
  },
  {
    row: 'local-suite-market', pkg: 'dsh-local-suite-market',
    zh: '本地工具 · 批量更新与 DSH 本体', en: 'Local Tools · Batch Market Maintenance',
    zhDesc: '批量更新 npm/GitHub 插件（红绿灯与自动回退）、本地 link 插件快照升级、DSH 桌面端更新兜底与 dshmarket_update 工具。',
    enDesc: 'Batch update npm/GitHub plugins with risk grading and rollback, local link plugin snapshots, DSH desktop update fallback and the dshmarket_update tool.',
    features: ['market-expand'],
    host: [
      ['market-updater', 'host-market-updater.js'],
      ['market-expand', 'host-market-expand.js'],
    ],
    assets: ['host-common.js', 'host-market-expand-updater.mjs', 'host-market-expand-progress.ps1'],
    tests: ['tests/market-expand.mjs', 'tests/market-updater.mjs'],
  },
  {
    row: 'local-suite-archive', pkg: 'dsh-local-suite-archive',
    zh: '本地工具 · 归档会话管理', en: 'Local Tools · Archive Manager',
    zhDesc: '归档/恢复/收藏/预览/批量整理会话，以及可即时开关的四个 Agent 归档工具。',
    enDesc: 'Archive, restore, favorite, preview and batch tidy sessions, plus four toggleable Agent archive tools.',
    features: ['archive-manager'],
    host: [['archive-manager', 'host-archive-manager.js']],
    assets: ['host-common.js', 'host-archive-tools-toggle.js', 'archive-manager'],
    tests: ['tests/archive-manager.mjs'],
  },
  {
    row: 'local-suite-brief', pkg: 'dsh-local-suite-brief',
    zh: '本地工具 · 会话简报侧栏', en: 'Local Tools · Session Brief Sidebar',
    zhDesc: '右侧栏「概要」标签展示进展、计划文件、产物与引用分区。',
    enDesc: 'Right sidebar Overview tab with progress, plan files, deliverables and references.',
    features: ['brief-sidebar'],
    host: [['brief-sidebar', 'host-brief-sidebar.js']],
    assets: ['host-common.js', 'brief-sidebar'],
    tests: ['tests/brief-sidebar.mjs'],
  },
  {
    row: 'local-suite-context', pkg: 'dsh-local-suite-context',
    zh: '本地工具 · 上下文压缩', en: 'Local Tools · Context Compaction',
    zhDesc: '按原生窗口百分比触发的 billion-context 压缩策略、阈值预设、冲突检查与压缩账本。',
    enDesc: 'Percentage-based billion-context compaction policy, threshold presets, conflict checks and compaction ledger.',
    features: ['billion-context'],
    host: [
      ['billion-context', 'host-billion-context.js'],
      ['billion-context-gate', 'host-billion-context-gate.js'],
    ],
    assets: ['host-common.js', 'billion-context'],
    tests: ['tests/billion-context.mjs'],
  },
  {
    row: 'local-suite-prompt', pkg: 'dsh-local-suite-prompt',
    zh: '本地工具 · 提示词增强', en: 'Local Tools · Prompt Rewriter',
    zhDesc: '输入框原地改写草稿、三套规则集、自定义规则与下一条提示词预测。',
    enDesc: 'In-place prompt enhancement with rule sets, custom rules and next-prompt prediction.',
    features: ['prompt-rewriter'],
    host: [['prompt-rewriter', 'host-prompt-rewriter.js']],
    assets: ['host-common.js', 'suite-config.js', 'prompt-rewriter'],
    config: 'prompt',
    tests: ['tests/prompt-rewriter.mjs'],
  },
  {
    row: 'local-suite-rewind', pkg: 'dsh-local-suite-rewind',
    zh: '本地工具 · 会话回溯', en: 'Local Tools · Session Rewind',
    zhDesc: '按消息回退会话并恢复工作区文件检查点，支持文件快照与自动清理设置。',
    enDesc: 'Rewind a session to a message and restore workspace file checkpoints, with snapshot and cleanup settings.',
    features: ['rewind'],
    host: [['rewind', 'host-rewind.js']],
    assets: ['host-common.js', 'suite-config.js', 'rewind'],
    config: 'rewind',
    tests: ['tests/rewind.mjs'],
  },
]

// ---- 1. 定位 17 个功能块 ----
const defRe = /^    function (make_\w+)\(/
const pushRe = /^    features\.push\(\['([\w-]+)', (make_\w+)\]\)$/
const defs = new Map()
const pushes = new Map()
LINES.forEach((line, index) => {
  const def = line.match(defRe)
  if (def) defs.set(def[1], index)
  const push = line.match(pushRe)
  if (push) pushes.set(push[1], { line: index, make: push[2] })
})
if (defs.size !== 17 || pushes.size !== 17) {
  throw new Error(`expected 17 feature definitions and pushes, got ${defs.size} / ${pushes.size}`)
}
for (const [id, push] of pushes) {
  if (!defs.has(push.make)) throw new Error(`missing definition for ${id}: ${push.make}`)
}
const featureBlocks = new Map()
for (const [id, push] of pushes) {
  let end = push.line - 1
  while (end > defs.get(push.make) && LINES[end].trim() === '') end--
  featureBlocks.set(id, LINES.slice(defs.get(push.make), end + 1).join('\n'))
}
// live-FS 浏览器端（liveFsKey/getLiveFsClient/useLive* 一组）统一收进核心 hub；
// sidebar-tidy 块内的原始定义剔除，避免组件包间出现两份 SSE 客户端。
{
  const from = LINES.findIndex(l => l.includes('// --- External filesystem change live client'))
  const to = LINES.findIndex((l, i) => i > from && l.includes('suite.liveWatch = {'))
  if (from < 0 || to < 0) throw new Error('live client block not found for sidebar strip')
  const sidebarPush = pushes.get('sidebar-tidy')
  const sidebarDef = defs.get(sidebarPush.make)
  let end = sidebarPush.line - 1
  while (end > sidebarDef && LINES[end].trim() === '') end--
  const kept = LINES.slice(sidebarDef, end + 1).filter((_, i) => {
    const abs = sidebarDef + i
    return abs < from || abs > to
  })
  featureBlocks.set('sidebar-tidy', kept.join('\n'))
}
// brief-sidebar 的客户端在原文件中引用了块顶的设置读写助手（常量 + 默认值 +
// readBriefSidebarSettings），它们位于域注释之后、make_brief_sidebar 之前，
// 按函数起切的特征块带不上这些定义，生成产物会出现 ReferenceError；这里把
// 前导段一并接回特征块，并守护切片不越界到上一个特征。
{
  const briefDef = defs.get(pushes.get('brief-sidebar').make)
  const briefBlockStart = LINES.findIndex(l => l.includes('域 13：会话简报'))
  if (briefBlockStart < 0 || briefBlockStart >= briefDef) throw new Error('brief-sidebar block header not found')
  const prelude = LINES.slice(briefBlockStart, briefDef).join('\n')
  for (const symbol of ['BRIEF_SIDEBAR_SETTINGS_KEY', 'BRIEF_SIDEBAR_SETTING_DEFAULTS', 'readBriefSidebarSettings']) {
    if (!prelude.includes(symbol)) throw new Error(`brief-sidebar prelude missing ${symbol}`)
  }
  featureBlocks.set('brief-sidebar', prelude + '\n' + featureBlocks.get('brief-sidebar'))
}
const allFeatures = [...pushes.keys()]
const assigned = COMPONENTS.flatMap(c => c.features)
if (assigned.length !== allFeatures.length || new Set(assigned).size !== 17 || allFeatures.some(id => !assigned.includes(id))) {
  throw new Error('component feature assignment does not cover all 17 features exactly once')
}
// 每个组件随包携带的领域测试（单一真源在 orig-suite/tests，生成器负责落位）。
const COMP_TESTS = {
  'local-suite': [],
  'local-suite-sidebar': ['blank-header-tabs', 'conversation-tabs', 'entry-menu', 'hide-workspace', 'reference-collapse'],
  'local-suite-session-move': ['host-session-move'],
  'local-suite-files': ['host-folder-list', 'host-folder-ops', 'host-file-editor', 'host-archived-sessions', 'dsh04-cleanup', 'apply-smoke', 'live-fs'],
  'local-suite-skills': ['host-skill-manager', 'host-skill-market', 'skill-market-e2e', 'composer-skills', 'skills-render'],
  'local-suite-effort': [],
  'local-suite-market': ['market-expand', 'market-updater'],
  'local-suite-archive': ['archive-manager'],
  'local-suite-brief': ['brief-sidebar'],
  'local-suite-context': ['billion-context'],
  'local-suite-prompt': ['prompt-rewriter'],
  'local-suite-rewind': ['rewind'],
}
for (const comp of COMPONENTS) comp.tests = (COMP_TESTS[comp.row] ?? []).map(name => `tests/${name}.mjs`)

const allHosts = readFileSync(path.join(SRC, 'index.js'), 'utf8')
  .match(/\['[\w-]+', [\w]+\]/g) || []
if (COMPONENTS.flatMap(c => c.host).length !== 16) throw new Error('expected 16 host modules across components')
if (!allHosts || allHosts.length !== 16) throw new Error('source index.js host manifest mismatch')

// ---- 2. 提取 core hub（含 liveWatch 共享块） ----
const preambleStart = LINES.findIndex(l => l.includes('// ---- shared integrated settings hub ----'))
// Include the `make_integrated_settings` closing brace: the features.push line
// (0-based index N) sits directly after it, so the slice must stop at N (not N-1).
const preambleEnd = pushes.get('integrated-settings').line
const preamble = LINES.slice(preambleStart, preambleEnd)
  .filter(line => line.trim() !== 'let switchSyncHook = null')
  .filter(line => !line.includes('subscribeSuiteSwitches(switchSyncHook)'))
  .filter((line, idx, arr) => !(line.trim() === '}' && arr[idx - 1]?.includes('switchSyncHook')))
  .filter(line => !/^\s*if \(switchSyncHook !== null\) \{$/.test(line))
  .join('\n')
const liveStart = LINES.findIndex(l => l.includes('// --- External filesystem change live client'))
const liveEnd = LINES.findIndex((l, i) => i > liveStart && l.includes('suite.liveWatch = {'))
if (liveStart < 0 || liveEnd < 0) throw new Error('liveWatch block not found')
const liveBlock = '  const React = suiteReact\n' + LINES.slice(liveStart, liveEnd).join('\n') + '\n' + LINES[liveEnd]

// ---- 3. 通用文案与资源 ----
const ICON_SVG = readFileSync(path.join(SUITE, 'icon.svg'), 'utf8')
const LICENSE = existsSync(path.join(SUITE, 'LICENSE')) ? readFileSync(path.join(SUITE, 'LICENSE'), 'utf8') : null

function writeJson(file, value) {
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8')
}

function localeFiles(dir, comp) {
  mkdirSync(path.join(dir, 'locale'), { recursive: true })
  const zh = { meta: { title: comp.zh, description: comp.zhDesc, detail: 'docs/DETAIL.md' } }
  const en = { meta: { title: comp.en, description: comp.enDesc, detail: 'docs/DETAIL.md' } }
  writeJson(path.join(dir, 'locale', 'zh.json'), zh)
  writeJson(path.join(dir, 'locale', 'en.json'), en)
  writeFileSync(path.join(dir, 'icon.svg'), ICON_SVG, 'utf8')
  if (LICENSE) writeFileSync(path.join(dir, 'LICENSE'), LICENSE, 'utf8')
  mkdirSync(path.join(dir, 'docs'), { recursive: true })
  writeFileSync(path.join(dir, 'docs', 'DETAIL.md'), [
    `# ${comp.zh}`,
    '',
    comp.zhDesc,
    '',
    `本组件是「本地工具合集」按功能域拆分后的独立 Cordis 插件行（\`${comp.row}\`），可单独在插件页启停；关闭后对应宿主能力、HTTP 路由、Agent 工具与客户端界面一并卸载。`,
    '',
    `设置入口统一在「本地工具设置」集成页；共享开关保存在浏览器本地存储，配置按组件行归属。`,
    '',
  ].join('\n'), 'utf8')
}

// 与拆分前单包一致的客户端依赖列表（HEAD package.json 原值）：核心包全量携带，
// 组件包在此基础上追加 dsh-local-suite（核心 hub），保证 require('react') 等解析顺序不变。
const BASE_CLIENT_INJECT = [
  '@deepseek-ai/dsh-client-locale',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-sidebar',
  '@deepseek-ai/dsh-client-ui-workspace',
  '@deepseek-ai/dsh-client-ui-conversation',
  '@deepseek-ai/dsh-client-ui-renderer',
  '@deepseek-ai/dsh-client-ui-session',
  '@deepseek-ai/dsh-client-ui-settings',
  '@deepseek-ai/dsh-client-ui-context-menu',
  '@deepseek-ai/dsh-client-ui-sidebar-right',
]

function packageManifest(comp) {
  const exports = {
    '.': './index.js',
    './client': './client.js',
    './locale/*.json': './locale/*.json',
    './icon': './icon.svg',
    './package.json': './package.json',
  }
  if (comp.row === 'local-suite-skills') exports['./skill-catalog.json'] = './skill-catalog.json'
  const files = [
    'index.js', 'client.js', 'locale/*.json', 'docs', 'icon.svg', 'package.json',
    ...comp.assets,
    // 宿主模块随包发布，否则 npm 包内 index.js 的 import 无文件可解析。
    ...comp.host.map(([, file]) => file),
  ]
  const client = {
    platform: 'web',
    inject: comp.core ? [...BASE_CLIENT_INJECT] : [...BASE_CLIENT_INJECT, 'dsh-local-suite'],
    immediately: comp.core === true,
  }
  const dsh = { client }
  if (comp.core) dsh.bundle = { patch: './cordis.patch.yml' }
  const pkg = {
    name: comp.pkg,
    version: VERSION,
    type: 'module',
    description: comp.zhDesc,
    license: 'MIT',
    author: 'FaustDream',
    homepage: `https://github.com/FaustDream/dsh-local-plugins/tree/main/packages/${comp.pkg}#readme`,
    repository: {
      type: 'git',
      url: 'https://github.com/FaustDream/dsh-local-plugins.git',
      directory: `packages/${comp.pkg}`,
    },
    keywords: [
      'dsh',
      'dsh-plugin',
      'deepseek-harness',
      comp.row,
      ...(comp.core ? ['dsh-bundle'] : []),
    ],
    exports,
    files,
    dsh,
    engines: { node: '>=22.0.0', dsh: '>=0.2.2-rc.1 <0.5.0-0' },
    peerDependencies: { '@deepseek-ai/schemastery': '>=3.19.0 <4.0.0' },
  }
  if (LICENSE) pkg.files.push('LICENSE')
  // 组件行客户端经 require('dsh-local-suite-hub') 取共享中枢；npm 依赖层面
  // 声明对核心包的依赖，安装单行时不会漏掉中枢。核心包自身不带任何依赖。
  if (!comp.core) pkg.dependencies = { 'dsh-local-suite': VERSION }
  return pkg
}

function hostBinding(file) {
  const parts = file.replace(/^host-/, '').replace(/\.js$/, '').split('-')
  return parts[0] + parts.slice(1).map(s => s[0].toUpperCase() + s.slice(1)).join('')
}

function hostIndex(comp) {
  const lines = [
    '/**',
    ` * ${comp.pkg} — host half (${comp.row}).`,
    ' * Mounted as an independent Cordis row; each host module keeps its own',
    ' * optional `inject` scope so a missing service pauses only this component.',
    ' */',
  ]
  for (const [, file] of comp.host) {
    lines.push(`import * as ${hostBinding(file)} from './${file}'`)
  }
  if (comp.config === 'prompt') {
    lines.push("import { Config } from './suite-config.js'")
  } else if (comp.config === 'rewind') {
    lines.push("import { Config } from './suite-config.js'")
  }
  if (comp.config) lines.push('', 'export { Config }')
  lines.push('', `export const name = '${comp.pkg}'`, '')
  lines.push('const HOST_MODULES = [')
  for (const [label, file] of comp.host) {
    lines.push(`  ['${label}', ${hostBinding(file)}],`)
  }
  lines.push(']', '')
  lines.push(`function reportFailure(ctx, label, error) {`)
  lines.push('  const text = `' + `[${comp.pkg}] ${'${label}'} host failed to apply` + '`')
  lines.push("  if (typeof ctx.logger?.warn === 'function') ctx.logger.warn(text, error)")
  lines.push('  else console.error(text, error)')
  lines.push('}', '')
  lines.push('function mountModule(ctx, config, label, module) {')
  lines.push('  const start = (scope) => {')
  lines.push('    const onCleanup = (cleanup) => {')
  lines.push("      if (typeof cleanup !== 'function') return")
  lines.push("      scope.effect(() => () => Promise.resolve(cleanup()).catch((error) => reportFailure(ctx, `${label} cleanup`, error)))")
  lines.push('    }')
  lines.push('    try {')
  lines.push('      const result = module.apply(scope, config)')
  lines.push("      if (result && typeof result.then === 'function') {")
  lines.push('        result.then(onCleanup).catch((error) => reportFailure(ctx, label, error))')
  lines.push('      } else {')
  lines.push('        onCleanup(result)')
  lines.push('      }')
  lines.push('    } catch (error) {')
  lines.push('      reportFailure(ctx, label, error)')
  lines.push('    }')
  lines.push('  }')
  lines.push('  const deps = Array.isArray(module.inject) ? module.inject : []')
  lines.push('  if (deps.length === 0) { start(ctx); return }')
  lines.push("  if (typeof ctx.inject === 'function') { ctx.inject(deps, start); return }")
  lines.push('  const available = deps.every((dep) => ctx[dep] !== undefined)')
  lines.push('  if (available) start(ctx)')
  lines.push('  else reportFailure(ctx, `${label} (missing: ${deps.filter((dep) => ctx[dep] === undefined).join(\', \')})`, new Error(\'required services are unavailable\'))')
  lines.push('}', '')
  lines.push('export function apply(ctx, config = {}) {')
  lines.push('  for (const [label, module] of HOST_MODULES) mountModule(ctx, config, label, module)')
  lines.push('}', '')
  return lines.join('\n')
}

const HUB_EXPORTS = [
  'suite', 'suiteReact', 'SuiteSwitch', 'GroupedSettings',
  'SettingsTabBoundary', 'SettingsTabBody',
  'getSuiteSwitches', 'getSuiteSwitch', 'setSuiteSwitch', 'subscribeSuiteSwitches',
  'getDragSettings', 'setDragSettings', 'subscribeDragSettings',
  'getReferenceCollapse', 'setReferenceCollapse', 'subscribeReferenceCollapse',
]

function coreClient() {
  const lines = [
    '// dsh-local-suite — core client half (settings hub + shared browser state).',
    // The hub is built inside the factory (it needs `require`), so the
    // provides arrow can only reference this outer binding; capturing a
    // factory-local `hub` here would throw ReferenceError on first require.
    'let hubExports = null',
    "window.__ModuleLoader__.load({",
    "  id: 'dsh-local-suite',",
    "  provides: { 'dsh-local-suite-hub': () => hubExports },",
    '  factory(require) {',
    preamble,
    '',
    '    // Shared live-FS watcher (one SSE stream per page) used by files and skills.',
    liveBlock,
    '',
    '    hubExports = {',
    ...HUB_EXPORTS.map(name => `      ${name},`),
    '    }',
    '    return {',
    '      inject: [],',
    '      apply(ctx) {',
    '        ctx.plugin(make_integrated_settings(require, suite))',
    '      },',
    '    }',
    '  },',
    '})',
    '',
  ]
  return lines.join('\n')
}

function featureClient(comp) {
  const lines = [
    `// ${comp.pkg} — client half (${comp.features.join(', ')}).`,
    'window.__ModuleLoader__.load({',
    `  id: '${comp.pkg}',`,
    '  factory(require) {',
    `    const { ${HUB_EXPORTS.join(', ')} } = require('dsh-local-suite-hub')`,
    '',
  ]
  for (const id of comp.features) {
    lines.push(`    // ---- feature: ${id} ----`)
    lines.push(featureBlocks.get(id))
    lines.push('')
  }
  lines.push('    return {')
  lines.push('      inject: [],')
  lines.push('      apply(ctx) {')
  lines.push('        const mountGated = (id, make, key) => {')
  lines.push('          let fork')
  lines.push('          const sync = () => {')
  lines.push('            if (getSuiteSwitch(key)) {')
  lines.push('              if (fork === undefined) {')
  lines.push('                try { fork = ctx.plugin(make(require, suite)) }')
  lines.push("                catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }")
  lines.push('              }')
  lines.push('            } else if (fork !== undefined) {')
  lines.push('              const old = fork')
  lines.push('              fork = undefined')
  lines.push('              Promise.resolve(old).then((instance) => { try { instance?.dispose?.() } catch {} }).catch(() => {})')
  lines.push('            }')
  lines.push('          }')
  lines.push('          sync()')
  lines.push(`          ctx.effect(() => subscribeSuiteSwitches(sync), '${comp.pkg}:gate:' + id)`)
  lines.push('        }')
  lines.push('        const mount = (id, make) => {')
  lines.push('          try { ctx.plugin(make(require, suite)) }')
  lines.push("          catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }")
  lines.push('        }')
  for (const id of comp.features) {
    const make = pushes.get(id).make
    if (GATED[id]) lines.push(`        mountGated('${id}', ${make}, '${GATED[id]}')`)
    else lines.push(`        mount('${id}', ${make})`)
  }
  lines.push('      },')
  lines.push('    }')
  lines.push('  },')
  lines.push('})')
  lines.push('')
  return lines.join('\n')
}

// ---- 4. 写出 12 个子包 ----
for (const comp of COMPONENTS) {
  const dir = comp.core ? SUITE : path.join(ROOT, 'packages', comp.pkg)
  if (!comp.core) {
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
  }
  writeJson(path.join(dir, 'package.json'), packageManifest(comp))
  writeFileSync(path.join(dir, 'index.js'), hostIndex(comp), 'utf8')
  writeFileSync(path.join(dir, 'client.js'), comp.core ? coreClient() : featureClient(comp), 'utf8')
  localeFiles(dir, comp)
  for (const asset of comp.assets) {
    const src = path.join(SRC, asset)
    const dst = path.join(dir, asset)
    if (!existsSync(src)) throw new Error(`missing asset: ${src}`)
    cpSync(src, dst, { recursive: true })
  }
  for (const [, file] of comp.host) {
    const src = path.join(SRC, file)
    if (!existsSync(src)) throw new Error(`missing host module: ${src}`)
    cpSync(src, path.join(dir, file))
  }
  for (const test of comp.tests ?? []) {
    const src = path.join(SRC, test)
    if (!existsSync(src)) throw new Error(`missing test: ${src}`)
    mkdirSync(path.dirname(path.join(dir, test)), { recursive: true })
    cpSync(src, path.join(dir, test))
  }
  // config 拆包：prompt / rewind 各自只保留本组件用到的 Config 字段
  if (comp.config) {
    const cfgPath = path.join(dir, 'suite-config.js')
    const cfgLines = readFileSync(path.join(ROOT, 'scripts', 'orig-suite', 'suite-config.js'), 'utf8').split('\n')
    const promptStart = cfgLines.findIndex(l => l.includes('// dsh-prompt-rewriter'))
    const rewindStart = cfgLines.findIndex(l => l.includes('// dsh-rewind-plugin'))
    const objectEnd = cfgLines.findIndex((l, i) => i > rewindStart && l.trim() === '})')
    const defaultsStart = cfgLines.findIndex(l => l.includes('PROMPT_REWRITER_DEFAULTS ='))
    const liveStartCfg = cfgLines.findIndex(l => l.includes('Read the live plain config object'))
    const header = [
      '/**',
      ` * ${comp.pkg} — ${comp.config} row config schema.`,
      ' */',
      "import z from '@deepseek-ai/schemastery'",
      '',
      'export const Config = z.object({',
    ]
    if (comp.config === 'prompt') {
      const body = cfgLines.slice(promptStart, rewindStart - 1)
      const defaults = cfgLines.slice(defaultsStart - 1, liveStartCfg - 1)
      const live = cfgLines.slice(liveStartCfg - 1)
      writeFileSync(cfgPath, [...header, ...body, '})', '', ...defaults, ...live].join('\n'), 'utf8')
    } else {
      const body = cfgLines.slice(rewindStart, objectEnd)
      const live = cfgLines.slice(liveStartCfg - 1)
      writeFileSync(cfgPath, [...header, ...body, '})', '', ...live].join('\n'), 'utf8')
    }
  }
}

// rewind 客户端设置作用域改为自身组件行
const rewindDir = path.join(ROOT, 'packages', 'dsh-local-suite-rewind')
const rewindClientPath = path.join(rewindDir, 'client.js')
const rewindClient = readFileSync(rewindClientPath, 'utf8')
  .replace(
    'var SETTINGS_ENTRY_ID = ["dsh-local-suite", "include:local-suite", "local-suite"];',
    'var SETTINGS_ENTRY_ID = ["dsh-local-suite-rewind", "include:local-suite-rewind", "local-suite-rewind"];',
  )
writeFileSync(rewindClientPath, rewindClient, 'utf8')

// ---- 5. 主包 patch / manifest / locale ----
const patch = [
  '# dsh-local-suite — one bundle to manage, twelve independently toggleable component rows.',
  '- insert:',
  ...COMPONENTS.map(comp => `    - id: ${comp.row}\n      name: '${comp.pkg}'`),
  '# billion-context 0.1.219 compaction gate (merged into local-suite-context).',
  '# host-billion-context-gate.js provides `biliBasicCompactionPolicy`.',
  '- id: compaction-basic',
  '  config:',
  '    auto: false',
  ...['preset-standard', 'preset-chat', 'preset-ptc', 'preset-minimal', 'preset-cordis']
    .flatMap(id => [`- id: ${id}`, '  inject: [biliBasicCompactionPolicy]']),
  '- id: llm-deepseek',
  '  config:',
  '    retryPolicy:',
  '      mode: normal',
  '      retryableCodes: [EMPTY_RESPONSE, RATE_LIMIT, SERVER, TIMEOUT, TRANSPORT, MALFORMED_RESPONSE]',
  '- id: llm-deepseek-account',
  '  config:',
  '    retryPolicy:',
  '      mode: normal',
  '      retryableCodes: [EMPTY_RESPONSE, RATE_LIMIT, SERVER, TIMEOUT, TRANSPORT, MALFORMED_RESPONSE]',
  '',
].join('\n')
writeFileSync(path.join(SUITE, 'cordis.patch.yml'), patch, 'utf8')

const mainPkg = JSON.parse(readFileSync(path.join(SUITE, 'package.json'), 'utf8'))
mainPkg.description = '本地工具合集的组件化 bundle：按功能域拆成十二个可独立启停的 Cordis 组件行，包含集成设置中枢、侧边栏与界面、会话跨工作区移动、文件夹与文件编辑、技能管理与技能市场、推理等级滑条、批量更新与 DSH 本体、归档会话管理、会话简报侧栏、上下文压缩、提示词增强与会话回溯；兼容 DSH 0.4 v3 工作区。'
mainPkg.dependencies = Object.fromEntries(COMPONENTS.filter(c => !c.core).map(c => [c.pkg, VERSION]))
mainPkg.files = [
  'AGENTS.md', 'index.js', 'client.js', 'cordis.patch.yml',
  'host-common.js', 'host-upstream-monitor.js', 'locale/*.json', 'docs', 'icon.svg', 'README.md', 'tests',
  'LICENSE',
]
writeJson(path.join(SUITE, 'package.json'), mainPkg)

const zhLocale = { meta: { title: '本地工具合集 · 核心', description: COMPONENTS[0].zhDesc, detail: 'docs/DETAIL.md' } }
const enLocale = { meta: { title: 'Local Tools Suite · Core', description: COMPONENTS[0].enDesc, detail: 'docs/DETAIL.md' } }
writeJson(path.join(SUITE, 'locale', 'zh.json'), zhLocale)
writeJson(path.join(SUITE, 'locale', 'en.json'), enLocale)

// 主包不再使用的旧宿主文件（已复制到对应子包）
for (const file of [
  'host-session-move.js', 'host-folder-list.js', 'host-folder-ops.js', 'host-file-editor.js',
  'host-archived-sessions.js', 'host-skill-manager.js', 'host-skill-market.js',
  'host-market-updater.js', 'host-market-expand.js', 'host-market-expand-updater.mjs',
  'host-market-expand-progress.ps1', 'host-archive-manager.js', 'host-archive-tools-toggle.js',
  'host-brief-sidebar.js', 'host-billion-context.js', 'host-billion-context-gate.js',
  'host-prompt-rewriter.js', 'host-rewind.js', 'live-fs.js',
  'archive-manager', 'brief-sidebar', 'billion-context', 'prompt-rewriter', 'rewind',
  'skill-catalog.json', 'suite-config.js',
  // 已迁移到组件子包的领域测试
  'tests/archive-manager.mjs', 'tests/blank-header-tabs.mjs', 'tests/brief-sidebar.mjs',
  'tests/billion-context.mjs', 'tests/composer-skills.mjs', 'tests/conversation-tabs.mjs',
  'tests/dsh04-cleanup.mjs', 'tests/entry-menu.mjs', 'tests/hide-workspace.mjs',
  'tests/host-archived-sessions.mjs', 'tests/host-file-editor.mjs', 'tests/host-folder-list.mjs',
  'tests/host-folder-ops.mjs', 'tests/host-session-move.mjs', 'tests/host-skill-manager.mjs',
  'tests/host-skill-market.mjs', 'tests/market-expand.mjs', 'tests/market-updater.mjs',
  'tests/reference-collapse.mjs', 'tests/skill-market-e2e.mjs', 'tests/skills-render.mjs',
  'tests/apply-smoke.mjs',
]) {
  try {
    rmSync(path.join(SUITE, file), { recursive: true, force: true })
  } catch (error) {
    if (error.code === 'EPERM') {
      console.warn(`[split-suite] skip locked leftover in main bundle: ${file} (loaded native addon; excluded from package files)`)
    } else {
      throw error
    }
  }
}

// Tests follow their domain into component packages; drop the stale copy from
// the main bundle once a component claims the same relative test path.
for (const comp of COMPONENTS) {
  if (comp.core) continue
  for (const test of comp.tests ?? []) {
    rmSync(path.join(SUITE, test), { force: true })
  }
}

// ---- 6. 产物自检：十二个 client.js 的 factory 与 apply 必须完整执行 ----
// 特征块按函数边界切割，块外的前导定义一旦漏带只有运行时才暴露
// （如 brief-sidebar 的设置助手）。生成后立即跑一遍可把这类缺口拦在提交前。
{
  const vmContextRun = (src, sandbox, filename) => {
    vm.createContext(sandbox)
    vm.runInContext(src, sandbox, { filename })
  }
  const observable = { module: null }
  const element = () => new Proxy(function () {}, {
    get: (t, p) => {
      if (p === 'style' || p === 'dataset') return {}
      if (p === 'classList') return { add() {}, remove() {}, contains: () => false }
      if (p === 'children' || p === 'childNodes') return []
      if (p === 'then' || p === Symbol.toPrimitive) return undefined
      return element()
    },
    apply: () => element(),
    construct: () => element(),
  })
  const reactStub = Object.assign(function () { return element() }, {
    createElement: (...a) => ({ type: a[0], props: a[1] ?? {}, children: a.slice(2).flat() }),
    useState: v => [v, () => {}], useEffect: () => {}, useLayoutEffect: () => {},
    useRef: v => ({ current: v }), useMemo: fn => fn(), useCallback: fn => fn,
    useSyncExternalStore: (sub, get) => get(), forwardRef: fn => fn, memo: x => x,
    Component: class {}, Fragment: 'Fragment',
  })
  const storage = new Map()
  const windowStub = {
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    document: {
      createElement: () => element(), createTextNode: () => element(),
      querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
      addEventListener() {}, removeEventListener() {},
      head: element(), body: element(), documentElement: element(),
    },
    navigator: { userAgent: 'node' },
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return [] } },
    IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} },
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    addEventListener() {}, removeEventListener() {}, scrollTo() {},
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    URL, URLSearchParams,
    fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }),
    __ModuleLoader__: { load: m => { observable.module = m } },
  }
  windowStub.window = windowStub
  windowStub.self = windowStub
  const tolerant = new Proxy(function () {}, {
    get: (t, p) => (p === 'then' || p === Symbol.toPrimitive ? undefined : tolerant),
    apply: () => tolerant, construct: () => ({}),
  })
  const mountErrors = []
  const applyAll = (pkgLabel, file) => {
    observable.module = null
    const sandbox = { ...windowStub, console }
    try {
      vmContextRun(readFileSync(file, 'utf8'), sandbox, file)
    } catch (error) {
      mountErrors.push(`${pkgLabel}: factory parse/run failed — ${error.message}`)
      return null
    }
    const loaded = observable.module
    if (!loaded || typeof loaded.factory !== 'function') {
      mountErrors.push(`${pkgLabel}: no loadable factory`)
      return null
    }
    try {
      return loaded.factory(id => (id === 'react' ? reactStub : id === 'dsh-local-suite-hub' ? hubRef.hub : tolerant))
    } catch (error) {
      mountErrors.push(`${pkgLabel}: factory — ${error.message}`)
      return null
    }
  }
  const hubRef = { hub: null }
  const mountedPlugins = []
  const collectCtx = {
    plugin(p) { mountedPlugins.push(p); return { dispose() {} } },
    effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {} },
  }
  const coreApi = applyAll('dsh-local-suite', path.join(SUITE, 'client.js'))
  if (coreApi) {
    try {
      coreApi.apply(collectCtx)
      hubRef.hub = observable.module.provides['dsh-local-suite-hub']()
    } catch (error) {
      mountErrors.push(`dsh-local-suite: apply — ${error.message}`)
    }
  }
  for (const comp of COMPONENTS) {
    if (comp.core) continue
    const api = applyAll(comp.pkg, path.join(ROOT, 'packages', comp.pkg, 'client.js'))
    if (!api || !hubRef.hub) continue
    try {
      api.apply(collectCtx)
    } catch (error) {
      mountErrors.push(`${comp.pkg}: apply — ${error.message}`)
    }
  }
  // 17 client features：集成设置中枢 1 个 + 十一个组件包 16 个。
  if (mountErrors.length === 0 && mountedPlugins.length !== 17) {
    mountErrors.push(`expected 17 feature plugins mounted across 12 bundles, got ${mountedPlugins.length}`)
  }
  if (mountErrors.length > 0) throw new Error(`client self-check failed:\n${mountErrors.join('\n')}`)
  console.log(`client self-check passed (${mountedPlugins.length} feature plugins across ${COMPONENTS.length} bundles)`)
}

console.log(`generated ${COMPONENTS.length} components (${allFeatures.length} client features, ${COMPONENTS.flatMap(c => c.host).length} host modules)`)
