/** Functional render test for the 关于和更新 settings tab (update availability only). */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('..', import.meta.url))
const source = fs.readFileSync(path.join(dir, 'client.js'), 'utf8')

// ---- minimal stateful hooks runtime ----
const hooks = new Map()
const ranEffects = new Set()
let index = 0
let effectIndex = 0
const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat() }),
  useState: (initial) => {
    const i = index++
    if (!hooks.has(i)) hooks.set(i, typeof initial === 'function' ? initial() : initial)
    return [hooks.get(i), (v) => { hooks.set(i, typeof v === 'function' ? v(hooks.get(i)) : v) }]
  },
  useEffect: (fn) => {
    const i = effectIndex++
    if (!ranEffects.has(i)) { ranEffects.add(i); fn() }
  },
  useRef: (v) => ({ current: v }),
  useSyncExternalStore: () => [],
  Component: class {},
}
const render = (component, props = {}) => { index = 0; effectIndex = 0; return component(props) }
const collect = (node, out = []) => {
  if (Array.isArray(node)) { for (const item of node) collect(item, out); return out }
  if (!node || typeof node !== 'object') return out
  if (typeof node.type === 'function') { collect(node.type(node.props), out); return out }
  out.push(node)
  for (const child of node.children ?? []) collect(child, out)
  return out
}
const textOf = (node) => {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object') return textOf(node.children ?? [])
  return ''
}

// ---- fake host payload: version facts only; stray release fields must be ignored by the UI ----
const checkedAt = '2026-12-26T10:30:00.000Z'
const payload = {
  phase: 'succeeded', checking: false, checkedAt, durationMs: 900, updateCount: 1, mergedCount: 5,
  items: [
    {
      id: 'dsh-archive-manager', label: 'DSH Archive Manager（归档管理）', kind: 'merged', npm: '@michengai/dsh-archive-manager', repo: 'MichengAI/dsh-archive-manager', repoUrl: 'https://github.com/MichengAI/dsh-archive-manager',
      baselineVersion: '1.10.3', mergedInto: '设置 → 归档会话（含归档对话工具）', latestVersion: '1.12.0', latestPublishedAt: '2026-12-25T14:22:02.147Z', hasUpdate: true, status: 'update', error: null, checkedAt,
      updates: [{ tag: 'v1.12.0', body: 'SECRET_BODY_SHOULD_NOT_RENDER' }], compareUrl: 'https://github.com/MichengAI/dsh-archive-manager/compare/v1.10.3...v1.12.0',
    },
    {
      id: 'dsh-codex-effort-slider', label: 'Codex 推理等级滑条', kind: 'merged', npm: 'dsh-codex-effort-slider', repo: 'Microqian2th/dsh-codex-effort-slider', repoUrl: 'https://github.com/Microqian2th/dsh-codex-effort-slider',
      baselineVersion: '2.0.6', mergedInto: '推理等级滑条', latestVersion: '2.0.6', latestPublishedAt: '2026-10-20T05:16:56Z', hasUpdate: false, status: 'current', error: null, checkedAt,
    },
    {
      id: 'dshmarket-update-helper', label: 'dshmarket 更新助手', kind: 'merged', npm: 'dshmarket-update-helper', repo: 'Vikrant-Aleph/dshmarket-update-helper', repoUrl: 'https://github.com/Vikrant-Aleph/dshmarket-update-helper',
      baselineVersion: '1.1.0', mergedInto: '插件市场 → 插件市场更新', latestVersion: '1.1.0', latestPublishedAt: '2026-10-26T09:46:56Z', hasUpdate: false, status: 'current', error: null, checkedAt,
    },
    {
      id: 'dsh-market-peek', label: '插件市场速览', kind: 'merged', npm: 'dsh-market-peek', repo: 'LyuYuxin/dsh-market-peek', repoUrl: 'https://github.com/LyuYuxin/dsh-market-peek',
      baselineVersion: '0.2.1', mergedInto: '插件市场 → 插件市场速览', latestVersion: null, latestPublishedAt: null, hasUpdate: null, status: 'error', error: 'npm: ENOTFOUND registry', checkedAt,
    },
    {
      id: 'dsh-market-expand', label: '插件市场补丁层（批量更新）', kind: 'merged', npm: null, repo: 'Jackbessaliuz/dsh-market-expand', repoUrl: 'https://github.com/Jackbessaliuz/dsh-market-expand',
      baselineVersion: '1.4.4', mergedInto: '插件市场 → 批量更新与 DSH 本体', latestVersion: '1.4.4', latestPublishedAt: '2026-11-19T10:54:17Z', hasUpdate: false, status: 'current', error: null, checkedAt,
    },
    {
      id: 'dsh-classic-coding', label: 'dsh-classic-coding', kind: 'reference', npm: 'dsh-classic-coding', repo: 'better-er/dsh-classic-coding', repoUrl: 'https://github.com/better-er/dsh-classic-coding',
      baselineVersion: null, mergedInto: '机制参考：文件预览「保持原生预览、显式保存」', latestVersion: '3.1.0', latestPublishedAt: '2026-12-01T00:00:00Z', hasUpdate: null, status: 'reference', error: null, checkedAt,
    },
    {
      id: 'dock-editor', label: 'dock-editor', kind: 'reference', npm: null, repo: 'AKS1st/dock-editor', repoUrl: 'https://github.com/AKS1st/dock-editor',
      baselineVersion: null, mergedInto: '机制参考：文件扩展名识别', latestVersion: '2.0.0', latestPublishedAt: null, hasUpdate: null, status: 'reference', error: null, checkedAt,
    },
  ],
}

const fetchLog = []
const intervals = []
const localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
const fakeFetch = async (url, init = {}) => {
  fetchLog.push({ url: String(url), method: init.method || 'GET', headers: init.headers || {} })
  if (String(url) !== '/api/local-suite/upstream-updates') throw new Error('unexpected url ' + url)
  if ((init.method || 'GET') === 'POST') return { ok: true, status: 200, json: async () => payload }
  return { ok: true, status: 200, json: async () => ({ phase: 'idle', checking: false, items: [] }) }
}
const sandbox = {
  localStorage, URL, setTimeout, clearTimeout,
  fetch: fakeFetch,
  window: {
    localStorage, setTimeout, clearTimeout,
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length },
    clearInterval: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    __ModuleLoader__: { load: m => { sandbox.loaded = m } },
  },
  console,
}
function tolerant() {
  return new Proxy(function () {}, {
    get(target, prop) {
      if (prop === 'then' || prop === Symbol.toPrimitive) return undefined
      return tolerant
    },
    apply() { return tolerant() },
    construct() { return {} },
  })
}

vm.createContext(sandbox)
vm.runInContext(source, sandbox, { filename: 'client.js' })

// 核心 client 直接构造 hub 并经 ctx.plugin 挂载 integrated-settings 子插件，
// 不再有 features 数组；hub 由 provides 暴露。
const api = sandbox.loaded.factory(id => (id === 'react' ? React : tolerant()))
const children = []
api.apply({ plugin: p => { children.push(p); return { then: resolve => resolve() } } })
assert.equal(children.length, 1, 'core mounts only the integrated-settings child plugin')
const suite = sandbox.loaded.provides['dsh-local-suite-hub']().suite
const tabs = () => new Map(suite.getSettingsTabs().map(t => [t.id, t]))
const cleanups = []
children[0].apply({
  effect(fn, label) { const d = fn(); cleanups.push({ label, dispose: d }); return d },
  slots: { inject(name, cb) { cb() }, register() { return () => {} } },
})

// ---- tab registration ----
assert.ok(tabs().has('about-updated'), '关于和更新 tab registered')
const tab = tabs().get('about-updated')
assert.equal(tab.label(), '关于和更新')
assert.equal(tab.order, 60)
assert.ok(tab.order > tabs().get('market').order, 'sits after 插件市场 tab')
assert.ok(tabs().has('general') && tabs().has('folder-and-file') && tabs().has('market'), 'existing tabs still registered')
assert.ok(cleanups.some(c => c.label === 'integrated-settings: about-updated tab'))

// ---- first render: idle cache -> auto triggers a check (POST) ----
render(tab.render().type)
await new Promise(r => setTimeout(r, 10))
assert.ok(fetchLog.some(c => c.method === 'GET' && c.url === '/api/local-suite/upstream-updates'), 'reads cached status on mount')
const post = fetchLog.find(c => c.method === 'POST')
assert.ok(post, 'idle status auto triggers a background check')
assert.equal(post.headers['x-local-suite-monitor'], '1', 'POST carries the monitor guard header')
assert.equal(intervals.length, 1, 'polls status while the tab stays mounted')
assert.equal(intervals[0].ms, 15000)

// ---- re-render with checked payload ----
const tree = render(tab.render().type)
const nodes = collect(tree)
const allText = nodes.map(textOf).join('\n')
assert.ok(allText.includes('上游插件更新提醒'), 'explains what this tab monitors')
assert.ok(allText.includes('共 5 个合并来源 · 1 个有更新'), 'summary counts merged sources and updates')
assert.ok(allText.includes('上次检查'), 'shows last check time')
assert.ok(allText.includes('有更新：DSH Archive Manager（归档管理）'), 'prominent notice names plugins with updates')
assert.equal(allText.includes('SECRET_BODY_SHOULD_NOT_RENDER'), false, 'release notes are never rendered')
assert.equal(allText.includes('更新日志'), true, 'intro states update logs are not shown')

const rows = nodes.filter(n => n.props && n.props['data-upstream-item'])
assert.equal(rows.length, 7, '5 merged plugins + 2 reference plugins all listed')
const mergedRows = rows.filter(n => !['dsh-classic-coding', 'dock-editor'].includes(n.props['data-upstream-item']))
assert.equal(mergedRows.length, 5)
assert.deepEqual(mergedRows.map(n => n.props['data-upstream-item']), [
  'dsh-archive-manager', 'dsh-market-peek', 'dsh-market-expand', 'dsh-codex-effort-slider', 'dshmarket-update-helper',
], 'updated item first, then errored, then up-to-date (collated by label)')

// updated item: badge + version facts + single upstream link, nothing expanded
const amRow = rows.find(n => n.props['data-upstream-item'] === 'dsh-archive-manager')
assert.equal(amRow.props['data-has-update'], 'true')
const amText = textOf(amRow)
assert.ok(amText.includes('有更新') && amText.includes('我们合入 v1.10.3 → 上游最新 v1.12.0'))
assert.ok(amText.includes('@michengai/dsh-archive-manager') && amText.includes('设置 → 归档会话（含归档对话工具）'))
assert.equal(amText.includes('v1.11.1'), false, 'no per-version notes list')
assert.equal(collect(amRow).some(n => n.type === 'pre' || n.type === 'details'), false, 'no expandable release content')
const amLinks = collect(amRow).filter(n => n.type === 'a')
assert.equal(amLinks.length, 1, 'one simple link to upstream releases')
assert.equal(amLinks[0].props.href, 'https://github.com/MichengAI/dsh-archive-manager/releases')
assert.equal(amLinks[0].props.target, '_blank')
assert.ok(String(amLinks[0].props.rel).includes('noopener'))

// up-to-date item: badge only
const expandRow = rows.find(n => n.props['data-upstream-item'] === 'dsh-market-expand')
const expandText = textOf(expandRow)
assert.ok(expandText.includes('已是最新') && expandText.includes('我们合入 v1.4.4 → 上游最新 v1.4.4'))
assert.equal(collect(expandRow).some(n => n.type === 'button'), false, 'no expand/collapse buttons on rows')

// error item still listed with failure badge
const peekRow = rows.find(n => n.props['data-upstream-item'] === 'dsh-market-peek')
assert.ok(textOf(peekRow).includes('检查失败') && textOf(peekRow).includes('npm: ENOTFOUND registry'))

// reference plugins sit in a collapsed details block
const details = nodes.find(n => n.type === 'details' && n.props && 'data-upstream-references' in n.props)
assert.ok(details, 'mechanism references in their own details block')
assert.ok(textOf(details).includes('机制参考来源（未内联上游代码，共 2 个）'))

// ---- filter: only updated ----
const onlyBtn = nodes.find(n => n.type === 'button' && n.props && 'data-upstream-only-filter' in n.props)
assert.equal(onlyBtn.props['aria-pressed'], 'false')
onlyBtn.props.onClick()
const filtered = collect(render(tab.render().type)).filter(n => n.props && n.props['data-upstream-item'])
const filteredMerged = filtered.filter(n => !['dsh-classic-coding', 'dock-editor'].includes(n.props['data-upstream-item']))
assert.deepEqual(filteredMerged.map(n => n.props['data-upstream-item']), ['dsh-archive-manager'], '只看有更新 keeps only updated rows')
const afterFilterNodes = collect(render(tab.render().type))
const allBtn = afterFilterNodes.find(n => n.type === 'button' && n.props && 'data-upstream-all-filter' in n.props)
assert.equal(allBtn.props['aria-pressed'], 'false')
allBtn.props.onClick()
assert.equal(collect(render(tab.render().type)).filter(n => n.props && n.props['data-upstream-item']).length, 7, '全部 restores every row')

// ---- manual refresh ----
const before = fetchLog.filter(c => c.method === 'POST').length
const refreshBtn = collect(render(tab.render().type)).find(n => n.type === 'button' && n.props && 'data-upstream-check-now' in n.props)
assert.ok(refreshBtn && refreshBtn.props.disabled === false)
refreshBtn.props.onClick()
await new Promise(r => setTimeout(r, 10))
assert.equal(fetchLog.filter(c => c.method === 'POST').length, before + 1, '立即检查全部 forces a fresh POST check')

// ---- cleanup: interval cleared when leaving ----
for (const c of cleanups) { if (typeof c.dispose === 'function') c.dispose() }
assert.equal(tabs().has('about-updated'), false, 'disposing hub removes the tab')
assert.equal(tabs().size, 0, 'all hub tabs unregistered on dispose')

console.log('PASS 关于和更新 tab: registration, update-only notice, minimal rows, filter, manual refresh')
