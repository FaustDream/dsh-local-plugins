/** 拆分后 dsh-local-suite-archive 子包：host 树、归档工具开关、纯模块与 client 插件测试。 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'
import { DEFAULT_ARCHIVE_TOOLS_ENABLED, DEFAULT_ENTRY_LOCATION, DEFAULT_FAVORITE_STAR_MODE, normalizeArchiveManagerSettings, normalizeArchiveToolsEnabled, normalizeEntryLocation, normalizeFavoriteStarMode } from '../archive-manager/plugin-settings.js'
import { authorizeExplorerPath } from '../archive-manager/explorer-path-policy.js'
import { ArchiveToolError, classifyCandidate, isAutomationSessionId, parseArchiveListArgs, parseArchiveSessionsArgs } from '../archive-manager/archive-policy.js'
import { isEligibleArchiveAgent } from '../archive-manager/archive-tools.js'
import { ARCHIVE_TOOLS_HEADER, ARCHIVE_TOOLS_ROUTE, archiveToolsStateFile, createArchiveToolsToggle } from '../host-archive-tools-toggle.js'

const dir = fileURLToPath(new URL('..', import.meta.url))
const packagesDir = path.dirname(dir)
const mainDir = path.join(packagesDir, 'dsh-local-suite')
const read = p => fs.readFileSync(path.join(dir, p), 'utf8')
const readMain = p => fs.readFileSync(path.join(mainDir, p), 'utf8')

// ---- 拆分后归档子包 host 树、许可证与包清单 ----
const amDir = path.join(dir, 'archive-manager')
const amFiles = fs.readdirSync(amDir)
for (const required of ['index.js', 'workspace.js', 'session-lifecycle.js', 'session-move.js', 'sidebar-entry.js', 'host-install.js', 'LICENSE', 'package.json']) {
  assert.ok(amFiles.includes(required), `archive-manager/${required} present`)
}
assert.ok(!amFiles.includes('client.js'), 'upstream browser bundle is inlined into suite client.js, not duplicated on disk')
assert.equal(amFiles.filter(f => f.endsWith('.js')).length, 25, '25 upstream host modules copied (chat tools, journal, policy, facts, service included)')
assert.ok(fs.readFileSync(path.join(amDir, 'LICENSE'), 'utf8').includes('Apache License'), 'upstream Apache-2.0 LICENSE preserved')
const amPkg = JSON.parse(fs.readFileSync(path.join(amDir, 'package.json'), 'utf8'))
assert.equal(amPkg.type, 'module')
assert.equal(amPkg.version, '1.12.4', 'merged upstream version recorded')
for (const peer of ['@deepseek-ai/cordis', '@deepseek-ai/dsh-workspace', '@deepseek-ai/dsh-typert-protocol', '@deepseek-ai/dsh-session-projection-cache', '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-storage-domain', '@deepseek-ai/dsh-spill-local', '@deepseek-ai/schemastery']) {
  assert.ok(peer in amPkg.peerDependencies, `nested package declares peer ${peer}`)
}

// ---- 1.12.4 issue #155 回归：域生命周期由托管控制器管理，不再缓存已关闭的 domain promise ----
const wsSource = read('archive-manager/workspace.js')
const hostInstallSource = read('archive-manager/host-install.js')
for (const marker of ['class ManagedDomainSlot', 'createWorkspaceDomainController', 'runWithManagedDomain', 'requireActiveDomainController', 'createDomainClosedError', 'attachStorageContext']) {
  assert.ok(wsSource.includes(marker), `workspace.js keeps ${marker} (issue #155 storage domain lifecycle)`)
}
assert.equal(wsSource.includes('this.archivedWorkspacesDomainPromise'), false, 'no uncached domain promise can outlive domain close')
assert.equal(wsSource.includes('this.favoriteDomainPromise'), false, 'no cached favorite domain promise')
assert.ok(hostInstallSource.includes('createWorkspaceDomainController(registry, { ownerCtx: ctx })'), 'host-install wires the managed domain controller')
assert.ok(hostInstallSource.includes('domainController.attachStorageContext(hostCtx)'), 'host-install attaches the live storage context')

const archivePkg = JSON.parse(read('package.json'))
const suitePkg = JSON.parse(readMain('package.json'))
for (const f of ['archive-manager', 'host-archive-tools-toggle.js']) {
  assert.ok(archivePkg.files.includes(f), `npm pack includes ${f}`)
}
assert.ok(fs.existsSync(path.join(dir, 'host-archive-manager.js')), 'archive host adapter lives in the archive package')
assert.ok(suitePkg.files.includes('host-upstream-monitor.js'), 'npm pack includes host-upstream-monitor.js in core')

const hostAdapter = read('host-archive-manager.js')
assert.ok(hostAdapter.includes("from './host-common.js'"), 'host adapter imports shared helpers')
assert.ok(hostAdapter.includes("from './host-archive-tools-toggle.js'"), 'host adapter uses the suite-side archive tools toggle')
assert.ok(hostAdapter.includes("from './archive-manager/index.js'"), 'host adapter wraps merged upstream entry')
assert.ok(hostAdapter.includes("export const inject = [...upstreamInject, 'connection']"), 'upstream deps plus suite connection route service')
assert.ok(hostAdapter.includes('archiveToolsEnabled: toggle.config'), 'upstream receives the live archive tools getter')
assert.ok(hostAdapter.includes('await cleanup()'), 'async upstream disposer awaited and returned to mountModule')
assert.ok(hostAdapter.includes('toggle.dispose()'), 'toggle route disposed with the module')

// ---- archive chat tools toggle: persisted state, guarded route, live reload signal ----
{
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-suite-archive-tools-'))
  const previous = process.env.DSH_LOCAL_SUITE_STATE_DIR
  process.env.DSH_LOCAL_SUITE_STATE_DIR = stateDir
  try {
    assert.equal(archiveToolsStateFile(), path.join(stateDir, 'local-suite-archive-tools.json'))
    const routes = []
    const emitted = []
    const ctx = {
      logger: { warn: () => {} },
      emit(event) { emitted.push(event) },
      connection: { fetch: { register(def) { routes.push(def); return () => { def.__unregistered = true } } } },
    }
    const toggle = createArchiveToolsToggle(ctx)
    assert.equal(toggle.config.get(), true, 'tools default on before any state file exists')
    assert.equal(routes.length, 1)
    assert.equal(routes[0].path, ARCHIVE_TOOLS_ROUTE)
    assert.deepEqual(routes[0].methods, ['GET', 'POST'])
    const handler = routes[0].fetch
    const url = 'http://127.0.0.1:4547' + ARCHIVE_TOOLS_ROUTE
    const post = (body, headers = {}) => handler(new Request(url, {
      method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { [ARCHIVE_TOOLS_HEADER]: '1', origin: 'http://127.0.0.1:4547', host: '127.0.0.1:4547', 'content-type': 'application/json', ...headers },
    }))

    assert.deepEqual(await (await handler(new Request(url))).json(), { enabled: true })
    assert.equal(emitted.length, 0, 'GET does not emit reload')
    assert.equal((await handler(new Request(url, { method: 'POST', headers: { origin: 'http://127.0.0.1:4547', host: '127.0.0.1:4547' }, body: '{"enabled":false}' }))).status, 403, 'missing custom header rejected')
    assert.equal((await post({ enabled: false }, { origin: 'https://evil.example' })).status, 403, 'cross-origin POST rejected')
    assert.equal((await post('{bad')).status, 400, 'invalid JSON rejected')
    assert.equal((await post({ enabled: 'no' })).status, 400, 'non-boolean value rejected')
    assert.equal(toggle.config.get(), true)

    const off = await post({ enabled: false })
    assert.equal(off.status, 200)
    assert.deepEqual(await off.json(), { enabled: false })
    assert.equal(toggle.config.get(), false, 'live getter reflects the toggle immediately')
    assert.deepEqual(JSON.parse(fs.readFileSync(archiveToolsStateFile(), 'utf8')), { archiveToolsEnabled: false }, 'state persisted to the host-side file')
    assert.deepEqual(emitted, ['app-boot/config-reload'], 'upstream config-reload listener notified once')

    await post({ enabled: false })
    assert.equal(emitted.length, 1, 'same value does not re-emit')
    assert.deepEqual(await (await handler(new Request(url))).json(), { enabled: false }, 'GET reflects persisted state')

    const second = createArchiveToolsToggle({ ...ctx, connection: { fetch: { register() { return () => {} } } } })
    assert.equal(second.config.get(), false, 'new host apply reads persisted off state')
    second.dispose()

    await post({ enabled: true })
    assert.equal(toggle.config.get(), true)
    assert.equal(emitted.length, 2)
    assert.deepEqual(JSON.parse(fs.readFileSync(archiveToolsStateFile(), 'utf8')), { archiveToolsEnabled: true })

    toggle.dispose()
    assert.equal(routes[0].__unregistered, true, 'toggle route unregistered on dispose')
  } finally {
    if (previous === undefined) delete process.env.DSH_LOCAL_SUITE_STATE_DIR
    else process.env.DSH_LOCAL_SUITE_STATE_DIR = previous
    fs.rmSync(stateDir, { recursive: true, force: true })
  }
}

const indexSrc = read('index.js')
assert.ok(indexSrc.includes("import * as archiveManager from './host-archive-manager.js'"), 'index imports archive-manager host module')
assert.ok(indexSrc.includes("['archive-manager', archiveManager]"), 'archive-manager registered in HOST_MODULES')
const mainIndexSrc = readMain('index.js')
assert.ok(mainIndexSrc.includes("import * as upstreamMonitor from './host-upstream-monitor.js'"), 'core index imports upstream monitor host module')
assert.ok(mainIndexSrc.includes("['upstream-monitor', upstreamMonitor]"), 'upstream-monitor registered in core HOST_MODULES')
const registeredHostModules = fs.readdirSync(packagesDir)
  .filter(name => name.startsWith('dsh-local-suite'))
  .reduce((count, name) => count + (fs.readFileSync(path.join(packagesDir, name, 'index.js'), 'utf8').match(/^  \['[a-z-]+', /gm) || []).length, 0)
assert.equal(registeredHostModules, 19, 'nineteen independent host modules registered across the split packages')
assert.ok(indexSrc.includes('result && typeof result.then === \'function\'') && indexSrc.includes('result.then(onCleanup).catch'), 'mountModule awaits promise-returning apply and binds async disposer')
assert.ok(indexSrc.includes('typeof cleanup !== \'function\'') && indexSrc.includes('onCleanup(result)'), 'sync apply returning a disposer is also honored')

// ---- upstream pure host modules behave as expected ----
assert.equal(DEFAULT_ENTRY_LOCATION, 'settings', 'default entry stays in settings page, no surprise sidebar icon')
assert.equal(DEFAULT_FAVORITE_STAR_MODE, 'all')
assert.equal(normalizeEntryLocation('bogus'), 'settings')
assert.equal(normalizeEntryLocation('sidebar'), 'sidebar')
assert.equal(normalizeFavoriteStarMode(false), 'none')
assert.equal(DEFAULT_ARCHIVE_TOOLS_ENABLED, true, 'archive chat tools default on')
assert.equal(normalizeArchiveToolsEnabled(undefined), true)
assert.equal(normalizeArchiveToolsEnabled(false), false)
assert.equal(normalizeArchiveToolsEnabled('false'), true, 'only an explicit boolean false disables tools')
assert.deepEqual(normalizeArchiveManagerSettings(null), { entryLocation: 'settings', sidebarFavoriteStar: 'all', archiveToolsEnabled: true })
assert.deepEqual(normalizeArchiveManagerSettings({ sidebarEntry: true, sidebarFavoriteStar: 'favorites' }), { entryLocation: 'both', sidebarFavoriteStar: 'favorites', archiveToolsEnabled: true })
assert.deepEqual(normalizeArchiveManagerSettings({ archiveToolsEnabled: false }), { entryLocation: 'settings', sidebarFavoriteStar: 'all', archiveToolsEnabled: false })

assert.equal(authorizeExplorerPath('C:\\Work\\Demo', ['c:/work/demo/']), 'c:/work/demo/', 'Windows path comparison is case/separator tolerant and returns the registered spelling')
assert.equal(authorizeExplorerPath('C:\\Work\\Other', ['C:\\Work\\Demo']), undefined, 'unregistered path is refused')
assert.equal(authorizeExplorerPath('relative/path', ['relative/path']), undefined, 'relative path is refused')
assert.equal(authorizeExplorerPath('', ['C:\\Work\\Demo']), undefined)

// ---- archive chat tools: argument policy, safety classification, agent eligibility ----
assert.equal(isAutomationSessionId('dsh-automation-session-abc'), true)
assert.equal(isAutomationSessionId('session-abc'), false)
assert.deepEqual(parseArchiveListArgs({}), { state: 'idle', days: 30, limit: 20 })
assert.deepEqual(parseArchiveListArgs({ state: 'unarchived', workspaceId: 'w1', limit: 5 }), { state: 'unarchived', workspaceId: 'w1', limit: 5 })
assert.throws(() => parseArchiveListArgs({ state: 'idle', cursor: 'x' }), (e) => e instanceof ArchiveToolError && e.code === 'INVALID_INPUT')
assert.throws(() => parseArchiveListArgs({ state: 'idle', limit: 999 }), ArchiveToolError)
assert.throws(() => parseArchiveListArgs({ state: 'archived', days: 3 }), ArchiveToolError)
assert.throws(() => parseArchiveListArgs({ state: 'idle', bogus: true }), ArchiveToolError)
assert.deepEqual(parseArchiveSessionsArgs({ planId: 'plan-1' }), { planId: 'plan-1' })
assert.deepEqual(parseArchiveSessionsArgs({ planId: 'plan-1', sessionIds: ['s1', 's2'] }), { planId: 'plan-1', sessionIds: ['s1', 's2'] })
assert.throws(() => parseArchiveSessionsArgs({ planId: 'plan-1', sessionIds: ['s1', 's1'] }), ArchiveToolError)
assert.throws(() => parseArchiveSessionsArgs({}), ArchiveToolError)
const safeFacts = {
  inScope: true, ownershipUnique: true, workspaceHidden: false, workspaceId: 'w1', sessionId: 's1', origin: 'rewind',
  archived: false, protectionTrusted: true, favorite: false, pinned: false, open: false, running: false, pendingInteraction: false,
  runningSubagentCount: 0, cooldown: false, blank: false, isCurrent: false, isAutomation: false, delegationDepth: 0,
  updatedAtTrusted: true, updatedAt: Date.parse('2026-01-01T00:00:00Z'),
}
const rule = { days: 30, asOf: Date.parse('2026-03-01T00:00:00Z') }
assert.equal(classifyCandidate(safeFacts, rule).eligible, true, 'idle safe session is eligible')
assert.equal(classifyCandidate({ ...safeFacts, favorite: true }, rule).reason, 'favorite', 'favorited sessions are skipped')
assert.equal(classifyCandidate({ ...safeFacts, pinned: true }, rule).reason, 'pinned', 'pinned sessions are skipped')
assert.equal(classifyCandidate({ ...safeFacts, running: true }, rule).reason, 'running', 'running sessions are skipped')
assert.equal(classifyCandidate({ ...safeFacts, runningSubagentCount: 1 }, rule).reason, 'subagent_active', 'active subagents block archiving')
assert.equal(classifyCandidate({ ...safeFacts, pendingInteraction: true }, rule).reason, 'pending', 'sessions awaiting interaction are skipped')
assert.equal(classifyCandidate({ ...safeFacts, open: true }, rule).reason, 'open', 'open sessions are skipped')
assert.equal(classifyCandidate({ ...safeFacts, cooldown: true }, rule).reason, 'cooldown', 'recently restored sessions are cooled down')
assert.equal(classifyCandidate({ ...safeFacts, updatedAt: Date.parse('2026-02-25T00:00:00Z') }, rule).reason, 'recent', 'recent activity is skipped')
assert.equal(classifyCandidate({ ...safeFacts, sessionId: 'dsh-automation-session-1' }, rule).reason, 'unsupported_origin', 'automation sessions are skipped')
assert.equal(classifyCandidate({ ...safeFacts, origin: 'subagent' }, rule).reason, 'unsupported_origin', 'subagent sessions are skipped')
assert.equal(classifyCandidate({ ...safeFacts, protectionTrusted: false }, rule).reason, 'unknown', 'unknown activity is treated conservatively')
assert.equal(isEligibleArchiveAgent({ id: 's1', session: { header: {} } }), true)
assert.equal(isEligibleArchiveAgent({ id: 's1', session: { header: { origin: 'subagent' } } }), false)
assert.equal(isEligibleArchiveAgent({ id: 's1', session: { header: { delegationDepth: 1 } } }), false)
assert.equal(isEligibleArchiveAgent({ id: 's1', options: { subagentDepth: 2 } }), false)
assert.equal(isEligibleArchiveAgent({ id: 'dsh-im-session-1' }), false, 'external IM sessions get no archive tools')
assert.equal(isEligibleArchiveAgent(null), false)

// ---- 归档子包 client 插件对象（共享 hub 两阶段加载） ----
const { hub } = loadCore()
const { loaded, source: clientSource, mounted } = loadFeatureMounted('dsh-local-suite-archive', hub)
assert.equal(loaded.id, 'dsh-local-suite-archive', 'archive feature bundle keeps its own module id')
const me = mounted.find(plugin => plugin?.__test && typeof plugin.apply === 'function')
assert.ok(me, 'archive-manager child plugin mounted by the archive feature')
const mainClientSource = readMain('client.js')
assert.deepEqual(Array.from(me.inject), ['slots', 'sessions', 'workspaces', 'locale', 'remote', 'typert'], 'archive manager keeps upstream inject list')
assert.equal(typeof me.apply, 'function')
assert.ok(clientSource.includes('apply(ctx, config) { return archivePlugin.apply(ctx, config) }'), 'wrapper forwards to upstream apply (which returns the async disposer promise)')
assert.ok(me.__test && typeof me.__test === 'object', 'upstream test seam exposed')
assert.ok(clientSource.includes("mountGated('archive-manager', make_archive_manager, 'archiveManager')"), 'gated by 通用 master switch')
assert.ok(mainClientSource.includes("'archiveManager', '归档会话管理（DSH Archive Manager）'"), 'listed in 小功能一览')
assert.ok(mainClientSource.includes('archiveManager: true'), 'switch defaults on')

// ---- upstream __test pure helpers still work after inlining ----
const t = me.__test
assert.equal(t.displayTitle({ title: '我的会话' }, k => k), '我的会话')
assert.equal(t.displayTitle({ blank: true }, k => '新会话'), '新会话')
assert.equal(t.displayTitle({ displayTitle: '标题' }, k => k), '标题')
assert.deepEqual([...t.toggleArchivedSelection(['a'], ['b', 'c'], true)], ['a', 'b', 'c'])
assert.deepEqual([...t.toggleArchivedSelection(['a', 'b'], ['b'], false)], ['a'])
assert.deepEqual([...t.pruneArchivedSelection(['a', 'b', 'c', 'a'], ['c', 'a'])], ['a', 'c'])
assert.deepEqual([...t.archivedSessionIdsInGroups([{ sessions: [{ id: 's1' }, { id: 's2' }] }, { sessions: [{ id: 's2' }, { id: 's3' }] }])], ['s1', 's2', 's3'])
assert.equal(t.isUnknownSessionError(new Error('UNKNOWN_SESSION')), true)
assert.equal(t.isUnknownSessionError('no such session'), true)
assert.equal(t.isUnknownSessionError(new Error('boom')), false)
const groups = [{ workspaceId: 'w1', sessionIds: ['s1', 's2'] }]
assert.deepEqual([...t.deriveArchivedBatchIds(['s1', 's2', 's3', 's4'], groups, { scope: 'all' }, {})], ['s1', 's2', 's3', 's4'])
assert.deepEqual([...t.deriveArchivedBatchIds(['s1', 's2', 's3', 's4'], groups, { scope: 'workspace', workspaceId: 'w1' }, {})], ['s1', 's2'])
assert.deepEqual([...t.deriveArchivedBatchIds(['s1', 's2', 's3', 's4'], groups, { scope: 'sessions', sessionIds: ['s2', 's4'] }, {})], ['s2', 's4'])
assert.deepEqual([...t.deriveArchivedBatchIds(['s1', 's2', 's3', 's4'], groups, { scope: 'other' }, {})], ['s3', 's4'])
assert.equal(t.isWorkspaceTaskCandidate('s1', { s1: { origin: 'rewind', blank: false } }, new Set()), true)
assert.equal(t.isWorkspaceTaskCandidate('s1', { s1: { origin: 'subagent' } }, new Set()), false, 'subagent-origin sessions are not bulk-archive candidates')
assert.equal(t.isWorkspaceTaskCandidate('s1', { s1: { origin: 'side' } }, new Set()), false, 'side-chat sessions are not bulk-archive candidates')
assert.equal(t.isWorkspaceTaskCandidate('s1', { s1: { blank: true } }, new Set()), false, 'blank sessions skipped')
assert.equal(t.isWorkspaceTaskCandidate('s1', {}, new Set()), false)
assert.ok(t.zh && typeof t.zh === 'object' && Object.keys(t.zh).length > 50, 'zh locale table inlined')
assert.ok(t.en && typeof t.en === 'object' && Object.keys(t.en).length > 50, 'en locale table inlined')
assert.equal(typeof t.ArchiveSelectionToolbar, 'function')
assert.equal(typeof t.ArchivedSessionsSection, 'function')
assert.ok(t.ARCHIVE_MANAGER_REMOTE, 'remote service name exposed')

console.log('PASS archive-manager host tree, license, async mount wiring, pure modules and inlined client plugin')
