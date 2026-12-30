/**
 * Functional tests for host-session-move.js against a real temporary storage
 * root and a small in-memory stand-in for workspaceRegistry / sessionPersistence.
 *
 * Covers: log rewriting (JSONL and multi-frame Zstandard), newest-first list
 * ordering with historyLimit, group creation, freeze, a successful move, a
 * rolled-back move, an audit-write failure on success, and refusal to leave a
 * newly created group behind for an invalid move.
 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir, stat as fsStat, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { zstdCompressSync, zstdDecompressSync, constants as zstdConstants } from 'node:zlib'
import { apply, rewrittenLog, scanZstdFrames } from '../host-session-move.js'

const results = []
let failed = 0
async function test(name, fn) {
  try {
    await fn()
    results.push(`PASS ${name}`)
  } catch (error) {
    failed += 1
    results.push(`FAIL ${name} — ${error && error.stack || error}`)
  }
}

/** Mirrors the DSH JSONL backend's project-directory key. */
function projectKey(cwd) {
  let readable = ''
  let separatorRun = false
  for (let i = 0; i < cwd.length; i += 1) {
    const code = cwd.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch === '/' || ch === '\\' || ch === ':') {
      if (!separatorRun) readable += '-'
      separatorRun = true
    } else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      readable += ch
      separatorRun = false
    } else {
      readable += `~${code.toString(16).toUpperCase().padStart(4, '0')}`
      separatorRun = false
    }
  }
  const slug = readable.replace(/^-+/, '') || 'root'
  return `--${slug.slice(0, 251)}--`
}

const base = await mkdtemp(path.join(tmpdir(), 'dsh-local-suite-move-'))
const wsA = path.join(base, 'wsA')
const wsB = path.join(base, 'wsB')
const sessionsRoot = path.join(base, 'sessions')
await mkdir(wsA, { recursive: true })
await mkdir(wsB, { recursive: true })
await mkdir(sessionsRoot, { recursive: true })
const realA = path.resolve(wsA)
const realB = path.resolve(wsB)

function logPathFor(cwd, id) {
  return path.join(sessionsRoot, projectKey(cwd), id, 'session.v4.jsonl')
}
function sessionHeader(id, cwd, createdAt) {
  return { type: 'session', id, cwd, createdAt, version: 4 }
}

// ---- pure log helpers ------------------------------------------------------

await test('rewrittenLog rewrites only the header of a plain JSONL log', async () => {
  const file = path.join(base, 'plain.jsonl')
  const original = `${JSON.stringify(sessionHeader('s1', realA, '2026-01-01T00:00:00.000Z'))}\n{"type":"message","text":"hello"}\n{"type":"message","text":"bye"}\n`
  await writeFile(file, original)
  const { data, oldCwd } = await rewrittenLog(file, realB)
  assert.equal(oldCwd, realA)
  const lines = data.toString('utf8').split('\n')
  assert.equal(JSON.parse(lines[0]).cwd, realB)
  assert.equal(JSON.parse(lines[0]).id, 's1')
  assert.equal(lines.slice(1).join('\n'), original.split('\n').slice(1).join('\n'))
  assert.equal(await readFile(file, 'utf8'), original, 'source file must not be touched by rewrittenLog')
})

await test('rewrittenLog keeps later Zstandard frames byte-for-byte', async () => {
  const file = path.join(base, 'multi.jsonl.zstd')
  const checksum = { params: { [zstdConstants.ZSTD_c_checksumFlag]: 1 } }
  const headerFrame = zstdCompressSync(Buffer.from(`${JSON.stringify(sessionHeader('s2', realA, '2026-01-01T00:00:00.000Z'))}\n`), checksum)
  const eventFrame1 = zstdCompressSync(Buffer.from('{"type":"message","n":1}\n'), checksum)
  const eventFrame2 = zstdCompressSync(Buffer.from('{"type":"message","n":2}\n'))
  await writeFile(file, Buffer.concat([headerFrame, eventFrame1, eventFrame2]))
  const { data, oldCwd } = await rewrittenLog(file, realB)
  assert.equal(oldCwd, realA)
  const scanned = scanZstdFrames(data)
  assert.equal(scanned.frames.length, 3)
  assert.equal(scanned.tornStart, undefined)
  const plain = zstdDecompressSync(data.subarray(scanned.frames[0].start, scanned.frames[0].end)).toString('utf8')
  assert.ok(plain.endsWith('\n') && plain.indexOf('\n') === plain.length - 1, 'header frame must contain exactly one line')
  assert.equal(JSON.parse(plain.trimEnd()).cwd, realB)
  const tail1 = data.subarray(scanned.frames[1].start, scanned.frames[1].end)
  const tail2 = data.subarray(scanned.frames[2].start, scanned.frames[2].end)
  assert.deepEqual(tail1, eventFrame1)
  assert.deepEqual(tail2, eventFrame2)
})

await test('rewrittenLog rejects a torn Zstandard frame and a bad first line', async () => {
  const checksum = { params: { [zstdConstants.ZSTD_c_checksumFlag]: 1 } }
  const file = path.join(base, 'torn.jsonl.zstd')
  const headerFrame = zstdCompressSync(Buffer.from(`${JSON.stringify(sessionHeader('s3', realA, '2026-01-01T00:00:00.000Z'))}\n`), checksum)
  await writeFile(file, Buffer.concat([headerFrame, Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x00])]))
  await assert.rejects(() => rewrittenLog(file, realB), /尾部不完整|完整帧/)
  const empty = path.join(base, 'empty.jsonl')
  await writeFile(empty, '{"type":"message"}\n')
  await assert.rejects(() => rewrittenLog(empty, realB), /第一行不是受支持的会话头/)
})

// ---- fixture: persistence + registry + ctx ---------------------------------

const { readdir: readDirEntries } = await import('node:fs/promises')
async function scanSnapshots() {
  const snapshots = []
  const keys = await readDirEntries(sessionsRoot, { withFileTypes: true }).catch(() => [])
  for (const key of keys) {
    if (!key.isDirectory()) continue
    const ids = await readDirEntries(path.join(sessionsRoot, key.name), { withFileTypes: true }).catch(() => [])
    for (const idDir of ids) {
      if (!idDir.isDirectory()) continue
      const file = path.join(sessionsRoot, key.name, idDir.name, 'session.v4.jsonl')
      let raw
      try {
        raw = await readFile(file, 'utf8')
      } catch {
        continue
      }
      const header = JSON.parse(raw.slice(0, raw.indexOf('\n')))
      const info = await fsStat(file)
      snapshots.push({
        header,
        revision: String(info.mtimeMs),
        sizeBytes: info.size,
        location: { kind: 'jsonl', path: file },
      })
    }
  }
  return snapshots
}

const headers = new Map()
const sessionPaths = new Map()
const missingSessionPaths = new Set()
const invalidSessionPaths = new Map()

const workspaceA = {
  id: 'ws-a',
  title: 'Workspace A',
  path: realA,
  sessionIds: [],
}
const workspaceB = {
  id: 'ws-b',
  title: 'Workspace B',
  path: realB,
  sessionIds: [],
}
let failAttach = null
for (const workspace of [workspaceA, workspaceB]) {
  workspace.detachSession = async function detach(sessionId) {
    this.sessionIds = this.sessionIds.filter((id) => id !== sessionId)
  }
  workspace.attachSession = async function attach(sessionId) {
    if (failAttach !== null && this === failAttach.workspace) {
      const error = failAttach.error
      failAttach = null
      throw error
    }
    this.sessionIds = [sessionId, ...this.sessionIds.filter((id) => id !== sessionId)]
  }
}
const registry = {
  headers,
  sessionPaths,
  missingSessionPaths,
  invalidSessionPaths,
  workspaces: [workspaceA, workspaceB],
  list() { return this.workspaces },
  async create(directory, title) {
    const workspace = {
      id: `ws-${this.workspaces.length + 1}`,
      title,
      path: path.resolve(directory),
      sessionIds: [],
    }
    workspace.detachSession = async function detach(sessionId) {
      this.sessionIds = this.sessionIds.filter((id) => id !== sessionId)
    }
    workspace.attachSession = async function attach(sessionId) {
      if (failAttach !== null && this === failAttach.workspace) {
        const error = failAttach.error
        failAttach = null
        throw error
      }
      this.sessionIds = [sessionId, ...this.sessionIds.filter((id) => id !== sessionId)]
    }
    this.workspaces.push(workspace)
    return workspace
  },
  async delete(id) {
    const index = this.workspaces.findIndex((workspace) => workspace.id === id)
    if (index < 0) return false
    this.workspaces.splice(index, 1)
    return true
  },
}

const persistence = {
  config: { root: sessionsRoot },
  async list() { return scanSnapshots() },
  async stat(id) {
    return (await scanSnapshots()).find((snapshot) => snapshot.header.id === id)
  },
}

const residents = new Set()
const agents = new Map()
let tool
let command
const cleanups = []
const ctx = {
  tools: { register(definition) { tool = definition; return () => { tool = undefined } } },
  commands: { register(definition) { command = definition; return () => { command = undefined } } },
  workspaceRegistry: registry,
  sessionPersistence: persistence,
  sessions: { get(id) { return residents.has(id) ? { header: headers.get(id) } : undefined } },
  agents: { get(id) { return agents.get(id) } },
  effect(callback) { const dispose = callback(); if (typeof dispose === 'function') cleanups.push(dispose) },
}
apply(ctx, { historyLimit: 2 })

// ---- list / groups / freeze ------------------------------------------------

await test('apply registers the tool and command and exposes two undo functions', async () => {
  assert.equal(typeof tool?.execute, 'function')
  assert.equal(typeof command?.handler, 'function')
  assert.equal(cleanups.length, 2)
})

await test('create_group allows duplicate titles on DSH 0.4 and rejects bad names', async () => {
  const sameTitle = await tool.execute({ action: 'create_group', name: 'Workspace A' })
  assert.equal(sameTitle.created, true, '0.4 workspace identity is by id, so a duplicate title is allowed')
  await registry.delete(sameTitle.workspace.id)
  await rm(sameTitle.workspace.path, { recursive: true, force: true })
  await assert.rejects(() => tool.execute({ action: 'create_group', name: 'x'.repeat(81) }), /1–80/)
  await assert.rejects(() => tool.execute({ action: 'create_group', name: '   ' }), /1–80/)
  const created = await tool.execute({ action: 'create_group', name: '归档 分组' })
  assert.equal(created.created, true)
  assert.equal(created.workspace.title, '归档 分组')
  assert.equal(created.workspace.virtual, true)
  const info = await fsStat(created.workspace.path)
  assert.equal(info.isDirectory(), true)
  // Give this group a session later; for now remove it so later tests start clean.
  await registry.delete(created.workspace.id)
  await rm(created.workspace.path, { recursive: true, force: true })
})

await test('freeze cancels with keepInbox, clears queued input when present, and settles to idle', async () => {
  const calls = []
  const agent = {
    status: 'running',
    inbox: { hasPending: true },
    cancel(cause, options = {}) {
      calls.push(options)
      if (!options.keepInbox) {
        this.inbox.hasPending = false
        this.status = 'idle'
      }
    },
  }
  agents.set('running-1', agent)
  residents.add('running-1')
  const frozen = await tool.execute({ action: 'freeze', sessionId: 'running-1' })
  assert.equal(frozen.changed, true)
  assert.equal(frozen.clearedQueuedInput, true)
  assert.equal(frozen.reason, 'turnCancelled')
  assert.equal(calls.length, 2)
  assert.equal(calls[0].keepInbox, true)
  assert.equal(calls[1].keepInbox, undefined)
  const again = await tool.execute({ action: 'freeze', sessionId: 'running-1' })
  assert.equal(again.changed, false)
  assert.equal(again.reason, 'idleAlready')
  agents.delete('running-1')
  residents.delete('running-1')
  const cold = await tool.execute({ action: 'freeze', sessionId: 'no-such-agent' })
  assert.equal(cold.reason, 'coldAlready')
})

// ---- sessions used by the move tests ---------------------------------------

const s1 = 'session-happy-1'
const s1Log = logPathFor(realA, s1)
await mkdir(path.dirname(s1Log), { recursive: true })
await writeFile(s1Log, `${JSON.stringify(sessionHeader(s1, realA, '2026-01-01T00:00:00.000Z'))}\n{"type":"message","text":"one"}\n`)
workspaceA.sessionIds = [s1]
const s2 = 'session-older-2'
const s2Log = logPathFor(realA, s2)
await mkdir(path.dirname(s2Log), { recursive: true })
await writeFile(s2Log, `${JSON.stringify(sessionHeader(s2, realA, '2025-01-01T00:00:00.000Z'))}\n`)
// A session with an even newer timestamp but no workspace membership, used only for ordering.
const s3 = 'session-newest-3'
const s3Log = logPathFor(realA, s3)
await mkdir(path.dirname(s3Log), { recursive: true })
await writeFile(s3Log, `${JSON.stringify(sessionHeader(s3, realA, '2027-01-01T00:00:00.000Z'))}\n`)

await test('list sorts by createdAt descending before applying historyLimit', async () => {
  const listed = await tool.execute({ action: 'list' })
  assert.equal(listed.total, 3)
  assert.equal(listed.sessions.length, 2)
  assert.deepEqual(listed.sessions.map((item) => item.id), [s3, s1])
  assert.equal(listed.sessions[1].state, 'cold')
  assert.equal(listed.sessions[1].workspaceId, 'ws-a')
  assert.equal(listed.sessions[1].location, sessionPaths.get(s3) ?? s1Log)
  assert.equal(listed.sessions[1].location, s1Log)
})

await test('a successful move rewrites header, relocates the directory, updates the registry and audits', async () => {
  const moved = await tool.execute({ action: 'move', sessionId: s1, target: 'ws-b' })
  assert.equal(moved.changed, true)
  assert.equal(moved.from, realA)
  assert.equal(moved.to, realB)
  assert.equal(moved.workspaceId, 'ws-b')
  assert.equal(moved.workspaceTitle, 'Workspace B')
  const destDir = path.join(sessionsRoot, projectKey(realB), s1)
  const destLog = path.join(destDir, 'session.v4.jsonl')
  const raw = await readFile(destLog, 'utf8')
  const lines = raw.split('\n')
  assert.equal(JSON.parse(lines[0]).cwd, realB)
  assert.equal(lines[1], '{"type":"message","text":"one"}')
  await assert.rejects(() => fsStat(path.dirname(s1Log)), /ENOENT/)
  assert.ok(moved.backup.startsWith(destDir), 'backup lives next to the relocated log')
  const backupRaw = await readFile(moved.backup, 'utf8')
  assert.equal(JSON.parse(backupRaw.split('\n')[0]).cwd, realA, 'backup keeps the old header')
  assert.equal(headers.get(s1).cwd, realB)
  assert.equal(sessionPaths.get(s1), realB)
  assert.deepEqual(workspaceA.sessionIds, [])
  assert.deepEqual(workspaceB.sessionIds, [s1])
  const files = await readdir(destDir)
  assert.equal(files.some((name) => name.includes('.tmp-session-move')), false)
  const audit = await readFile(path.join(sessionsRoot, 'session-workspace-move-audit.jsonl'), 'utf8')
  const entry = JSON.parse(audit.trim().split('\n').at(-1))
  assert.equal(entry.sessionId, s1)
  assert.equal(entry.workspaceId, 'ws-b')
  assert.equal(entry.backup, moved.backup)
  // Moving to the workspace it is already in is a no-op.
  const same = await tool.execute({ action: 'move', sessionId: s1, target: 'ws-b' })
  assert.equal(same.changed, false)
  assert.equal(same.workspaceId, 'ws-b')
  // Put it back for later tests (reverse move must work as well).
  const back = await tool.execute({ action: 'move', sessionId: s1, target: 'ws-a' })
  assert.equal(back.changed, true)
  assert.deepEqual(workspaceA.sessionIds, [s1])
  assert.deepEqual(workspaceB.sessionIds, [])
})

await test('a refused move does not create the requested virtual group', async () => {
  const running = { status: 'running', inbox: { hasPending: false }, cancel() {} }
  agents.set(s1, running)
  const before = registry.list().length
  await assert.rejects(
    () => tool.execute({ action: 'move', sessionId: s1, target: 'Should Not Exist', createGroup: true }),
    /正在执行任务/,
  )
  assert.equal(registry.list().length, before)
  assert.equal(registry.list().some((workspace) => workspace.title === 'Should Not Exist'), false)
  agents.delete(s1)
  residents.add(s1)
  await assert.rejects(() => tool.execute({ action: 'move', sessionId: s1, target: 'ws-b' }), /驻留在内存中/)
  assert.ok(sessionPaths.get(s1) === realA)
  residents.delete(s1)
})

const sf = 'session-fail-1'
const sfLog = logPathFor(realA, sf)
await mkdir(path.dirname(sfLog), { recursive: true })
await writeFile(sfLog, `${JSON.stringify(sessionHeader(sf, realA, '2026-02-01T00:00:00.000Z'))}\n{"type":"message","text":"keep"}\n`)
workspaceA.sessionIds = [s1, sf]

await test('a failure while attaching rolls back directory, log, caches and workspace membership', async () => {
  // Seed a stale cache entry to prove the old values are restored, not deleted.
  headers.set(sf, sessionHeader(sf, realA, '2026-02-01T00:00:00.000Z'))
  sessionPaths.set(sf, realA)
  missingSessionPaths.add(sf)
  const beforeText = await readFile(sfLog, 'utf8')
  failAttach = { workspace: workspaceB, error: new Error('attach exploded') }
  await assert.rejects(() => tool.execute({ action: 'move', sessionId: sf, target: 'ws-b' }), (error) => {
    assert.match(error.message, /会话移动失败：attach exploded/)
    assert.match(error.message, /已回滚/)
    return true
  })
  assert.equal(await readFile(sfLog, 'utf8'), beforeText)
  await assert.rejects(() => fsStat(path.join(sessionsRoot, projectKey(realB), sf)), /ENOENT/)
  // The empty project-key folder may remain after rollback; the session directory must not.
  const leftover = await readdir(path.join(sessionsRoot, projectKey(realB))).catch(() => [])
  assert.equal(leftover.includes(sf), false)
  assert.equal(headers.get(sf).cwd, realA)
  assert.equal(sessionPaths.get(sf), realA)
  assert.equal(missingSessionPaths.has(sf), true)
  assert.equal(invalidSessionPaths.has(sf), false)
  // Re-attaching on rollback prepends the id, so compare membership, not order.
  assert.deepEqual([...workspaceA.sessionIds].sort(), [s1, sf].sort())
  assert.deepEqual(workspaceB.sessionIds, [])
  const audit = await readFile(path.join(sessionsRoot, 'session-workspace-move-audit.jsonl'), 'utf8')
  const entry = JSON.parse(audit.trim().split('\n').at(-1))
  assert.equal(entry.ok, false)
  assert.equal(entry.sessionId, sf)
  assert.match(entry.error, /attach exploded/)
  assert.deepEqual(entry.rollbackFailures, [])
})

await test('a move into a new group that fails removes the group again', async () => {
  let createdWorkspace
  const origCreate = registry.create
  // The freshly created workspace is known only after registry.create returns:
  // arm failAttach for it at that moment so its attachSession call fails.
  registry.create = async function createAndArm(directory, title) {
    const workspace = await origCreate.call(registry, directory, title)
    createdWorkspace = workspace
    failAttach = { workspace, error: new Error('attach new group failed') }
    return workspace
  }
  try {
    await assert.rejects(
      () => tool.execute({ action: 'move', sessionId: sf, target: '临时组', createGroup: true }),
      /attach new group failed.*已回滚/,
    )
  } finally {
    registry.create = origCreate
  }
  assert.ok(createdWorkspace !== undefined)
  assert.equal(registry.list().some((workspace) => workspace.id === createdWorkspace.id), false)
  await assert.rejects(() => fsStat(createdWorkspace.path), /ENOENT/)
  assert.equal(await readFile(sfLog, 'utf8').then((text) => JSON.parse(text.split('\n')[0]).cwd), realA)
  await assert.rejects(() => fsStat(path.join(sessionsRoot, projectKey(realB), sf)), /ENOENT/)
})

await test('a successful move still reports success when the audit log cannot be written', async () => {
  const auditPath = path.join(sessionsRoot, 'session-workspace-move-audit.jsonl')
  await rm(auditPath, { force: true })
  await mkdir(auditPath) // appendFile to a directory fails
  try {
    const moved = await tool.execute({ action: 'move', sessionId: sf, target: 'ws-b' })
    assert.equal(moved.changed, true)
    assert.equal(moved.to, realB)
    assert.match(moved.auditWarning, /审计日志写入失败/)
    const destLog = path.join(sessionsRoot, projectKey(realB), sf, 'session.v4.jsonl')
    assert.equal(JSON.parse((await readFile(destLog, 'utf8')).split('\n')[0]).cwd, realB)
  } finally {
    await rm(auditPath, { recursive: true, force: true })
  }
})

await test('the command handler parses text and JSON forms and reports errors as error results', async () => {
  const ok = await command.handler({ rawInput: `freeze ${sf}` })
  assert.equal(ok.kind, 'success')
  assert.equal(JSON.parse(ok.text).reason, 'coldAlready')
  const bad = await command.handler({ rawInput: 'to missing-session ws-b' })
  assert.equal(bad.kind, 'error')
  assert.match(bad.text, /持久化存储里没有会话/)
  const listed = await command.handler({ rawInput: '' })
  assert.equal(listed.kind, 'success')
  assert.ok(Array.isArray(JSON.parse(listed.text).sessions))
  const json = await command.handler({ rawInput: '{ bad json' })
  assert.equal(json.kind, 'error')
})

await test('delegates to workspaceRegistry.moveSessionToWorkspace when the overlay is installed', async () => {
  const id = 'overlay-resident-session'
  const from = logPathFor(realA, id)
  await mkdir(path.dirname(from), { recursive: true })
  await writeFile(from, JSON.stringify(sessionHeader(id, realA, '2026-01-01T00:00:00.000Z')) + '\n')
  residents.add(id)
  let called = null
  let receiver = null
  registry.enqueueOperation = async (operation) => operation()
  registry.moveSessionToWorkspace = async function (input) {
    called = input
    receiver = this
    await this.enqueueOperation(async () => {})
    return { ok: true, moved: true, ...input }
  }
  try {
    const result = await tool.execute({ action: 'move', sessionId: id, target: 'ws-b' })
    assert.equal(result.delegated, true)
    assert.equal(receiver, registry, 'overlay must be called with the registry as receiver')
    assert.equal(called.sessionId, id)
    assert.equal(called.targetWorkspaceId, 'ws-b')
    assert.equal(result.from, realA)
    assert.equal(result.to, realB)
    assert.equal(await readFile(from, 'utf8').then(text => JSON.parse(text.split('\n')[0]).cwd), realA,
      'delegation must not run our own file rewrite')
  } finally {
    delete registry.moveSessionToWorkspace
    delete registry.enqueueOperation
    residents.delete(id)
    await rm(path.dirname(from), { recursive: true, force: true })
  }
})

await test('disposers clear the tool and command', async () => {
  for (const dispose of cleanups.splice(0)) await dispose()
  assert.equal(tool, undefined)
  assert.equal(command, undefined)
  await rm(base, { recursive: true, force: true })
})

console.log(results.join('\n'))
process.exit(failed === 0 ? 0 : 1)
