/**
 * Functional tests for host-archived-sessions.js: workspace-scoped filtering of
 * DSH's global archived session ids and unarchive-on-restore.
 */
import assert from 'node:assert/strict'
import { apply } from '../host-archived-sessions.js'

const routes = new Map()
let effectDispose
const archived = new Set(['s-a1', 's-a2', 's-b1', 's-missing'])
const headers = {
  's-a1': { id: 's-a1', cwd: 'D:\\Work\\Alpha', createdAt: '2026-12-20T00:00:00.000Z' },
  's-a2': { id: 's-a2', cwd: 'D:\\Work\\Alpha\\sub', createdAt: '2026-12-21T00:00:00.000Z' },
  's-b1': { id: 's-b1', cwd: 'D:\\Work\\Beta', createdAt: '2026-12-22T00:00:00.000Z' },
}
const titles = { 's-a1': 'Alpha chat', 's-b1': 'Beta chat' }
const restored = []
const ctx = {
  connection: {
    fetch: {
      register(definition) {
        routes.set(definition.path, definition.fetch)
        return () => routes.delete(definition.path)
      },
    },
  },
  workspaceRegistry: {
    get archivedSessionIds() { return [...archived] },
    list: () => [
      { id: 'ws-a', title: 'Alpha', path: 'D:\\Work\\Alpha' },
      { id: 'ws-b', title: 'Beta', path: 'D:\\Work\\Beta' },
    ],
    async readSessionHeader(id) { return headers[id] },
    async unarchiveSession(id) { archived.delete(id); restored.push(id) },
  },
  sessionPersistence: {
    async stat(id) { return headers[id] ? { header: headers[id] } : undefined },
  },
  sessionQuery: {
    async readTitle(id) { return titles[id] },
  },
  effect(callback) {
    const dispose = callback()
    if (typeof dispose === 'function') effectDispose = dispose
  },
}

apply(ctx)
assert.equal(routes.size, 2, 'registers list and restore routes')

const list = routes.get('/api/local-suite/workspace-archives')
const restore = routes.get('/api/local-suite/workspace-archives-restore')

const ok = await list(new Request('http://localhost/api/local-suite/workspace-archives?workspaceId=ws-a'))
assert.equal(ok.status, 200)
const body = await ok.json()
assert.equal(body.workspace.id, 'ws-a')
assert.deepEqual(body.sessions.map(s => s.id), ['s-a1'], 'only exact workspace cwd matches, not a subdirectory')
assert.equal(body.sessions[0].title, 'Alpha chat')
assert.equal(body.archivedTotal, 4)

const byPathValue = process.platform === 'win32' ? 'd:\\work\\beta\\' : 'D:\\Work\\Beta\\'
const byPath = await list(new Request(`http://localhost/api/local-suite/workspace-archives?path=${encodeURIComponent(byPathValue)}`))
assert.equal(byPath.status, 200)
assert.deepEqual((await byPath.json()).sessions.map(s => s.id), ['s-b1'],
  process.platform === 'win32' ? 'path lookup is case-insensitive' : 'path lookup tolerates a trailing separator')

const missing = await list(new Request('http://localhost/api/local-suite/workspace-archives?workspaceId=unknown'))
assert.equal(missing.status, 200, 'unknown workspace returns empty list instead of failing')
assert.deepEqual((await missing.json()).sessions, [])

// ui-workspace context-menu targets can carry ids/paths not present in
// workspaceRegistry.list(); resolve them through ctx.workspaces snapshot.
ctx.workspaces = {
  list: {
    getSnapshot: () => ({
      items: [{ workspaceId: 'ui-gamma', title: 'Gamma', path: 'D:\\Work\\Gamma' }],
    }),
  },
}
headers['s-g1'] = { id: 's-g1', cwd: 'D:\\Work\\Gamma', createdAt: '2026-12-23T00:00:00.000Z' }
titles['s-g1'] = 'Gamma chat'
archived.add('s-g1')
const viaUiWorkspace = await list(new Request('http://localhost/api/local-suite/workspace-archives?workspaceId=ui-gamma'))
assert.equal(viaUiWorkspace.status, 200)
assert.deepEqual((await viaUiWorkspace.json()).sessions.map(s => s.id), ['s-g1'])

const badRestore = await restore(new Request('http://localhost/api/local-suite/workspace-archives-restore', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
}))
assert.equal(badRestore.status, 400)

const done = await restore(new Request('http://localhost/api/local-suite/workspace-archives-restore', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: 's-a1' }),
}))
assert.equal(done.status, 200)
assert.deepEqual(restored, ['s-a1'])
assert.deepEqual(ctx.workspaceRegistry.archivedSessionIds, ['s-a2', 's-b1', 's-missing', 's-g1'])

await effectDispose()
assert.equal(routes.size, 0, 'disposer unregisters both routes')
console.log('PASS host-archived-sessions (7 assertions)')
