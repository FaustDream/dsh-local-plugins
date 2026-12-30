/** DSH 0.4 清理与 v3 工作区兼容性回归检查（拆分后核心包 + 子包结构）。 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { workspaceMainDirectory } from '../../dsh-local-suite/host-common.js'
import { parseSessionFileAddress } from '../host-file-editor.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const packagesRoot = path.dirname(root)
const coreRoot = path.join(packagesRoot, 'dsh-local-suite')
const read = (dir, name) => readFileSync(path.join(dir, name), 'utf8')
const coreClient = read(coreRoot, 'client.js')
const filesClient = read(root, 'client.js')
const patch = read(coreRoot, 'cordis.patch.yml')
const clientDirs = ['dsh-local-suite', ...readdirSync(packagesRoot).filter(name => name.startsWith('dsh-local-suite-'))]
const clientSources = clientDirs.map(name => ({ name, source: read(path.join(packagesRoot, name), 'client.js') }))

// v3 workspaces replaced `path` with defaultEnvironmentId.
const registry = {
  environments: {
    mainDirectory: (id) => (id === 'env-1' ? 'D:\\work\\project-a' : undefined),
  },
}
assert.equal(workspaceMainDirectory(registry, { id: 'w1', defaultEnvironmentId: 'env-1' }), 'D:\\work\\project-a')
assert.equal(workspaceMainDirectory(registry, { id: 'w2', path: 'D:\\legacy' }), 'D:\\legacy')
assert.equal(workspaceMainDirectory(registry, { id: 'w3', cwd: 'D:\\cwd' }), 'D:\\cwd')
assert.equal(workspaceMainDirectory(registry, { id: 'w4', defaultEnvironmentId: 'missing' }), '')

// Editing addresses on a remote execution host cannot be satisfied by the local fs module.
assert.equal(parseSessionFileAddress('dsh-resource://file/session/s1/D%3A%2Fwork%2Fnotes.md?host=exec-1').hostId, 'exec-1')
assert.equal(parseSessionFileAddress('dsh-resource://file/session/s1/D%3A%2Fwork%2Fnotes.md').hostId, undefined)

// 拆分后：核心包提供共享 hub，files 子包以独立模块 id 消费它并挂载四类宿主路由。
assert.equal(coreClient.includes("id: 'dsh-local-suite'"), true, 'core client keeps the hub module id')
assert.equal(coreClient.includes("provides: { 'dsh-local-suite-hub': () => hubExports }"), true, 'core exposes the shared hub')
assert.equal(filesClient.includes("id: 'dsh-local-suite-files'"), true, 'files client keeps its own module id')
assert.equal(filesClient.includes("require('dsh-local-suite-hub')"), true, 'files client consumes the shared hub')
const filesIndex = read(root, 'index.js')
const hostBindings = { 'folder-list': 'folderList', 'folder-ops': 'folderOps', 'archived-sessions': 'archivedSessions', 'file-editor': 'fileEditor' }
for (const [label, binding] of Object.entries(hostBindings)) {
  assert.equal(filesIndex.includes(`['${label}', ${binding}]`), true, `files host half mounts ${label}`)
}

// Built-in DSH 0.4 features superseded in this plugin: no client half may carry them.
for (const removed of ['make_market_updater', 'make_market_peek', 'registerTodoDockShadow', 'shadowDock(']) {
  for (const { name, source } of clientSources) {
    assert.equal(source.includes(removed), false, `${name}/client.js no longer carries ${removed}`)
  }
}
assert.equal(read(path.join(packagesRoot, 'dsh-local-suite-market'), 'host-market-updater.js').includes('/api/market-update-helper'), false, 'no duplicate market update route')
assert.equal(read(coreRoot, 'host-upstream-monitor.js').includes('dsh-codex-effort-slider'), true, 'effort slider upstream tracker retained')
assert.equal(read(coreRoot, 'host-upstream-monitor.js').includes('dsh-market-peek'), false, 'retired market peek tracker removed')
assert.equal(patch.includes('- id: command-compact'), false, '/compact restored from DSH 0.4')
assert.equal(patch.includes('auto: false'), true, 'native auto compaction stays gated by billion-context')
assert.equal(patch.includes('- id: local-suite-files'), true, 'files row registered in core bundle patch')

console.log('PASS DSH 0.4 duplicate removal, split-layout structure and v3 workspace compatibility')
