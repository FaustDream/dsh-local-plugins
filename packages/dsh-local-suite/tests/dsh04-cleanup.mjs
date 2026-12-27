/** DSH 0.4 cleanup and v3 workspace compatibility regression checks. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { workspaceMainDirectory } from '../host-common.js'
import { parseSessionFileAddress } from '../host-file-editor.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const read = (name) => readFileSync(path.join(root, name), 'utf8')
const client = read('client.js')
const patch = read('cordis.patch.yml')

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

// Built-in DSH 0.4 features superseded in this plugin.
for (const removed of ['make_market_updater', 'make_market_peek', 'registerTodoDockShadow', 'shadowDock(']) {
  assert.equal(client.includes(removed), false, `client.js no longer carries ${removed}`)
}
assert.equal(read('host-market-updater.js').includes('/api/market-update-helper'), false, 'no duplicate market update route')
assert.equal(read('host-upstream-monitor.js').includes('dsh-codex-effort-slider'), true, 'effort slider upstream tracker retained')
assert.equal(read('host-upstream-monitor.js').includes('dsh-market-peek'), false, 'retired market peek tracker removed')
assert.equal(patch.includes('- id: command-compact'), false, '/compact restored from DSH 0.4')
assert.equal(patch.includes('auto: false'), true, 'native auto compaction stays gated by billion-context')

console.log('PASS DSH 0.4 duplicate removal and v3 workspace compatibility')
