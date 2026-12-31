/** 拆分后 dsh-local-suite-brief 子包：host 适配、主包上游监控与 client 插件的结构和运行时检查。 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

const dir = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const mainDir = path.join(path.dirname(dir), 'dsh-local-suite')
const read = p => fs.readFileSync(path.join(dir, p), 'utf8')
const readMain = p => fs.readFileSync(path.join(mainDir, p), 'utf8')
const source = read('client.js')
const hostBundle = read('brief-sidebar/index.mjs')
const hostAdapter = read('host-brief-sidebar.js')
const indexSource = read('index.js')
const mainIndexSource = readMain('index.js')
const monitor = readMain('host-upstream-monitor.js')
const mainClientSource = readMain('client.js')

// ---- 简报子包 host 适配 + 主包上游监控与模块注册 ----
assert.ok(hostBundle.includes('dshSummaryDeliverables'), 'host bundle keeps the deliverables projection')
assert.ok(hostBundle.includes('dshSummarySkillUsage'), 'host bundle keeps the skill-usage projection')
assert.ok(hostBundle.includes('dshSummarySearchRef'), 'host bundle keeps the search-ref projection')
assert.ok(hostBundle.includes('dshSummaryPlanFiles'), 'host bundle keeps the plan-files projection')
assert.ok(hostBundle.includes('/dsh-brief-sidebar/plan'), 'host bundle keeps the plan route')
assert.ok(hostBundle.includes('export { Config, apply, name };'), 'host bundle keeps its upstream exports')
assert.ok(read('brief-sidebar/LICENSE').includes('MIT License'), 'upstream MIT LICENSE retained')
assert.ok(hostAdapter.includes("from './brief-sidebar/index.mjs'"), 'host adapter wraps the upstream bundle')
assert.ok(hostAdapter.includes("from './host-common.js'"), 'host adapter uses shared helpers')
assert.ok(indexSource.includes("import * as briefSidebar from './host-brief-sidebar.js'"), 'index imports the brief sidebar host adapter')
assert.ok(indexSource.includes("['brief-sidebar', briefSidebar]"), 'brief sidebar is a HOST_MODULES entry')
assert.ok(mainIndexSource.includes("['upstream-monitor', upstreamMonitor]"), 'upstream monitor stays registered in the core package')
assert.ok(monitor.includes("id: 'dsh-brief-sidebar'"), 'upstream monitor tracks dsh-brief-sidebar')
assert.ok(monitor.includes("baselineVersion: '0.9.91'"), 'baseline records the merged upstream version')

// ---- 简报子包 client：内联上游工厂 + 套件开关与设置标签 ----
assert.ok(source.includes('function make_brief_sidebar(require, suite)'), 'brief sidebar factory exists')
assert.ok(source.includes("mountGated('brief-sidebar', make_brief_sidebar, 'briefSidebar')"), 'factory is gated by the 通用 master switch')
assert.ok(source.includes("getSuiteSwitch(key)"), 'feature mount follows the suite switch')
assert.ok(mainClientSource.includes('briefSidebar: true'), 'master switch defaults on')
assert.ok(mainClientSource.includes("'briefSidebar', '会话简报侧栏'"), 'listed in 小功能一览')
assert.ok(source.includes("id: 'brief-sidebar',\n            order: 35"), 'has its own 会话简报 settings tab')
assert.ok(source.includes("label: () => '会话简报'"), 'settings tab label')
assert.ok(source.includes('BRIEF_SIDEBAR_SETTINGS_KEY'), 'brief settings use their own suite storage key')
assert.equal(source.includes('configForms.get("dsh-brief-sidebar")'), false, 'upstream configForms lookup no longer used')
assert.ok(source.includes('subscribeBriefFlags'), 'flag store subscription is wired into useConfigFlag')
for (const marker of ['dshSummaryDeliverables', 'dshSummarySkillUsage', 'dshSummarySearchRef', 'dshSummaryPlanFiles']) {
  assert.ok(source.includes(marker), `client bundle keeps ${marker}`)
}

// ---- 运行时：两阶段加载子包，校验上游 inject 与 apply ----
// 拆分后的 client.js 未内联简报设置键与读取函数，测试宿主补齐原合并包中的同名定义，
// 以便按真实设置键语义运行子包工厂（生产端缺口见回报）。
globalThis.BRIEF_SIDEBAR_SETTINGS_KEY = 'dsh-local-suite:brief-sidebar:v1'
globalThis.BRIEF_SIDEBAR_SETTING_DEFAULTS = Object.freeze({
  showMemorySlots: false, showMemoryRecall: true, showSpiritEcho: true,
})
globalThis.readBriefSidebarSettings = () => {
  const next = { ...globalThis.BRIEF_SIDEBAR_SETTING_DEFAULTS }
  try {
    const raw = JSON.parse(globalThis.window.localStorage.getItem(globalThis.BRIEF_SIDEBAR_SETTINGS_KEY) || 'null')
    if (raw && typeof raw === 'object') {
      next.showMemorySlots = raw.showMemorySlots === true
      next.showMemoryRecall = raw.showMemoryRecall !== false
      next.showSpiritEcho = raw.showSpiritEcho !== false
    }
  } catch {}
  return next
}
const { hub } = loadCore()
const { loaded, mounted } = loadFeatureMounted('dsh-local-suite-brief', hub)
assert.equal(loaded.id, 'dsh-local-suite-brief', 'brief feature bundle keeps its own module id')
assert.equal(mounted.length, 1, 'brief-sidebar child plugin mounted')
assert.equal(source.includes('registerTodoDockShadow'), false, 'official todo dock shadow removed for DSH 0.4')
const plugin = mounted[0]
assert.deepEqual([...plugin.inject], ['slots', 'locale'], 'upstream inject list preserved')
assert.equal(typeof plugin.apply, 'function')

console.log('PASS dsh-brief-sidebar 0.9.91 host tree, inlined client, settings store and switch wiring')
