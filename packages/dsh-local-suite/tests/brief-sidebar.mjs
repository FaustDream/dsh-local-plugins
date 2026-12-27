/** Structural + runtime checks for the merged dsh-brief-sidebar 0.9.90 integration. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const read = p => fs.readFileSync(path.join(dir, p), 'utf8')
const source = read('client.js')
const hostBundle = read('brief-sidebar/index.mjs')
const hostAdapter = read('host-brief-sidebar.js')
const indexSource = read('index.js')
const monitor = read('host-upstream-monitor.js')

// ---- host half: unmodified upstream bundle + adapter + module registration ----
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
assert.ok(monitor.includes("id: 'dsh-brief-sidebar'"), 'upstream monitor tracks dsh-brief-sidebar')
assert.ok(monitor.includes("baselineVersion: '0.9.90'"), 'baseline records the merged upstream version')

// ---- client half: inlined upstream factory + suite wiring ----
assert.ok(source.includes('function make_brief_sidebar(require, suite)'), 'brief sidebar factory exists')
assert.ok(source.includes("features.push(['brief-sidebar', make_brief_sidebar])"), 'factory is registered as a child plugin')
assert.ok(source.includes("id: 'brief-sidebar', domain: '会话简报'"), 'FEATURE_CATALOG declares the feature')
assert.ok(source.includes("'brief-sidebar': 'briefSidebar'"), 'gated by the 通用 master switch')
assert.ok(source.includes('briefSidebar: true'), 'master switch defaults on')
assert.ok(source.includes("'briefSidebar', '会话简报侧栏'"), 'listed in 小功能一览')
assert.ok(source.includes("id: 'brief-sidebar',\n            order: 35"), 'has its own 会话简报 settings tab')
assert.ok(source.includes("label: () => '会话简报'"), 'settings tab label')
assert.ok(source.includes("dsh-local-suite:brief-sidebar:v1"), 'brief settings use their own suite storage key')
assert.equal(source.includes('configForms.get("dsh-brief-sidebar")'), false, 'upstream configForms lookup no longer used')
assert.ok(source.includes('subscribeBriefFlags'), 'flag store subscription is wired into useConfigFlag')
for (const marker of ['dshSummaryDeliverables', 'dshSummarySkillUsage', 'dshSummarySearchRef', 'dshSummaryPlanFiles']) {
  assert.ok(source.includes(marker), `client bundle keeps ${marker}`)
}

// ---- runtime: factory still exports the upstream inject and apply ----
const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat() }),
  useState: v => [v, () => {}], useRef: v => ({ current: v }), useEffect: () => {}, useCallback: fn => fn,
  useMemo: fn => fn(), useSyncExternalStore: () => ({}), Component: class {},
}
const storage = new Map()
const localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) }
const sandbox = {
  localStorage,
  window: { localStorage, __ModuleLoader__: { load: m => { sandbox.loaded = m } } },
  console,
}
vm.createContext(sandbox)
vm.runInContext(source.replace('\n    const features = []\n', '\n    const features = []; globalThis.__features = features\n'), sandbox, { filename: 'client.js' })
const suiteApi = sandbox.loaded.factory(() => React)
assert.equal(typeof suiteApi.apply, 'function')
const features = new Map(sandbox.__features)
assert.equal(features.size, 17)
assert.equal(source.includes('registerTodoDockShadow'), false, 'official todo dock shadow removed for DSH 0.4')
const plugin = features.get('brief-sidebar')(() => React, {})
assert.deepEqual([...plugin.inject], ['slots', 'locale'], 'upstream inject list preserved')
assert.equal(typeof plugin.apply, 'function')

console.log('PASS dsh-brief-sidebar 0.9.90 host tree, inlined client, settings store and switch wiring')
