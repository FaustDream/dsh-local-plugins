/**
 * Live filesystem change delivery for the local tools suite.
 *
 * One SSE stream per owner carries coalesced change frames to the browser so
 * the folder tree, file editor and skill list refresh without polling. The
 * browser twin caps its subscription sets at 32 dirs / 32 files / 8 skill
 * roots per owner; this hub enforces the same caps server-side.
 *
 * Watching rules:
 * - Directories use one non-recursive OS handle per path, refcounted across
 *   owners, so two owners watching the same directory share a single handle.
 *   Changes inside subdirectories intentionally do not fire the parent handle.
 * - Files are watched through a handle on their parent directory filtered by
 *   basename, so atomic saves (write temp + rename over the target) and
 *   delete + recreate both survive.
 * - Skill roots watch the root plus every direct child directory (upstream
 *   bundle skills keep SKILL.md one level down); any entry change on the root
 *   also reports a `skills` frame so externally created bundles are picked up
 *   without a directory scan.
 * - `rename` events invalidate cached @file search indexes through the Host
 *   fileReferences service; invalidation is bounded and never scans.
 */
import { readdirSync, watch } from 'node:fs'
import { basename, isAbsolute, join } from 'node:path'
import { isSameOriginPost, json, readJsonObject } from './host-common.js'

export const FS_WATCH_PATH = '/api/local-suite/fs-watch'
export const FS_SYNC_PATH = '/api/local-suite/fs-watch-sync'
const LIVE_HEADER = 'x-local-suite-live'

const MAX_DIRS = 32
const MAX_FILES = 32
const MAX_SKILL_DIRS = 8
const MAX_OWNERS = 32
const OWNER_PATTERN = /^[A-Za-z0-9._-]{1,64}$/
const SKILL_ENTRY = 'skill.md'
const EMPTY_FRAME = 'event: resync\ndata: {}\n\n'
const READY_FRAME = 'event: ready\ndata: {}\n\n'

const encoder = new TextEncoder()

function normalizePath(value) {
  let text = String(value || '').replace(/\\/g, '/').replace(/\/{2,}/g, '/')
  while (text.length > 1 && text.endsWith('/')) text = text.slice(0, -1)
  if (text === '') return ''
  return typeof process !== 'undefined' && process.platform === 'win32' ? text.toLowerCase() : text
}

function samePath(one, two) {
  return normalizePath(one) === normalizePath(two)
}

function isSkillEntry(filename) {
  return normalizePath(filename).toLowerCase() === SKILL_ENTRY
}

function frameBytes(frame) {
  return encoder.encode(`event: change\ndata: ${JSON.stringify(frame)}\n\n`)
}

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/**
 * Fixed-capacity async queue of pre-encoded SSE chunks.
 *
 * Once full, further pushes drop the oldest entry and arm the overflow flag;
 * the first read that finds the queue empty then yields one `resync` frame so
 * a slow consumer can never miss the fact that intermediate state was lost.
 */
export class SseRing {
  constructor(capacity = 64) {
    this.capacity = Math.max(1, Number(capacity) || 64)
    this.slots = []
    this.overflow = false
    this.closed = false
    this.waiters = []
  }

  get size() {
    return this.slots.length
  }

  push(chunk) {
    if (this.closed) return
    this.slots.push(chunk)
    if (this.slots.length > this.capacity) {
      this.slots.splice(0, this.slots.length - this.capacity)
      this.overflow = true
    }
    this._wake()
  }

  close() {
    this.closed = true
    this._wake()
  }

  async next() {
    for (;;) {
      const item = this.slots.shift()
      if (item !== undefined) return { value: item, done: false }
      if (this.overflow) {
        this.overflow = false
        return { value: encoder.encode(EMPTY_FRAME), done: false }
      }
      if (this.closed) return { value: undefined, done: true }
      await new Promise((resolve) => this.waiters.push(resolve))
    }
  }

  _wake() {
    const waiters = this.waiters
    this.waiters = []
    for (const resolve of waiters) resolve()
  }
}

/**
 * Invalidate cached @file search indexes after entry renames.
 *
 * The Host fileReferences service exposes one search per agent; invalidating
 * is bounded by the number of searches and never triggers a rescan. Unknown
 * shapes are ignored so older or newer Hosts degrade to a cache miss.
 */
export function invalidateFileReferences(ctx, paths = []) {
  const searches = ctx?.get?.('fileReferences')?.searches
  if (!(searches instanceof Map)) return 0
  let invalidated = 0
  for (const entry of searches.values()) {
    const search = entry?.search
    if (typeof search?.invalidate !== 'function') continue
    try {
      search.invalidate()
      invalidated += 1
    } catch {}
  }
  if (invalidated > 0 && paths.length > 0 && typeof ctx?.logger?.debug === 'function') {
    try { ctx.logger.debug(`[local-suite] invalidated ${invalidated} file-reference searches for ${paths.length} renames`) } catch {}
  }
  return invalidated
}

/**
 * Create one shared watch hub. Watchers are refcounted across owners, so two
 * owners watching the same directory share a single OS handle; the handle
 * only closes when the last owner stops watching it.
 */
export function createLiveFsHub(ctx = {}, options = {}) {
  const debounceMs = Math.max(0, Number(options.debounceMs ?? 40))
  const maxWaitMs = Math.max(0, Number(options.maxWaitMs ?? 150))
  const retryMs = Math.max(0, Number(options.retryMs ?? 500))
  const refInvalidationMs = Math.max(0, Number(options.refInvalidationMs ?? 60))
  const maxOwners = Math.max(1, Number(options.maxOwners ?? MAX_OWNERS))
  const owners = new Map()
  const handles = new Map()
  let disposed = false

  function stats() {
    return {
      owners: owners.size,
      subs: handles.size,
      activeWorkers: handles.size,
    }
  }

  function assertOwner(owner) {
    if (typeof owner !== 'string' || !OWNER_PATTERN.test(owner)) {
      throw new HttpError(400, 'owner must be a plain id without spaces')
    }
  }

  function assertPaths(value, cap, label) {
    if (!Array.isArray(value)) throw new HttpError(400, `${label} must be an array`)
    if (value.length > cap) throw new HttpError(400, `too many ${label}`)
    for (const entry of value) {
      if (typeof entry !== 'string' || entry.includes('\0') || !isAbsolute(entry)) {
        throw new HttpError(400, `${label} entries must be absolute paths`)
      }
    }
  }

  function scheduleOwner(owner) {
    if (!owner.open || owner.flushTimer !== null || disposed) return
    owner.flushTimer = setTimeout(() => {
      owner.flushTimer = null
      flushOwner(owner)
    }, debounceMs)
    if (owner.firstEventAt === null) owner.firstEventAt = Date.now()
    if (owner.maxWaitTimer === null) {
      owner.maxWaitTimer = setTimeout(() => {
        owner.maxWaitTimer = null
        flushOwner(owner)
      }, Math.max(debounceMs, maxWaitMs))
    }
  }

  function flushOwner(owner) {
    if (!owner.open || owner.ring === undefined) return
    const frame = collectFrame(owner)
    if (frame === null) return
    owner.ring.push(frameBytes(frame))
  }

  function collectFrame(owner) {
    const frame = {}
    if (owner.changedDirs.size > 0) frame.dirs = [...owner.changedDirs]
    if (owner.changedFiles.size > 0) frame.files = [...owner.changedFiles]
    if (owner.changedSkills.size > 0) frame.skills = true
    if (frame.dirs === undefined && frame.files === undefined && !frame.skills) return null
    owner.changedDirs.clear()
    owner.changedFiles.clear()
    owner.changedSkills.clear()
    return frame
  }

  function notifyOwners(match, mark) {
    for (const owner of owners.values()) {
      if (!owner.open || !match(owner)) continue
      mark(owner)
      scheduleOwner(owner)
    }
  }

  function attachRecord(key, path, kind, onEvent) {
    const existing = handles.get(key)
    if (existing !== undefined) {
      existing.refs += 1
      return existing
    }
    const record = {
      key,
      path,
      kind,
      refs: 1,
      handle: undefined,
      retryTimer: null,
      children: kind === 'skill-root' ? new Map() : undefined,
      onEvent,
    }
    handles.set(key, record)
    arm(record)
    return record
  }

  function arm(record) {
    try {
      const target = record.kind === 'file' ? dirnameOf(record.path) : record.path
      record.handle = watch(target, { persistent: true, recursive: false }, (eventType, filename) => {
        record.onEvent(record, eventType, filename)
      })
      record.handle.on('error', () => {
        if (record.closed) return
        try { record.handle?.close() } catch {}
        record.handle = undefined
        record.retryTimer = setTimeout(() => {
          record.retryTimer = null
          if (!record.closed) arm(record)
        }, retryMs)
      })
    } catch {
      record.retryTimer = setTimeout(() => {
        record.retryTimer = null
        if (!record.closed) arm(record)
      }, retryMs)
    }
  }

  function releaseRecord(key) {
    const record = handles.get(key)
    if (record === undefined) return
    record.refs -= 1
    if (record.refs > 0) return
    handles.delete(key)
    if (record.retryTimer !== null) clearTimeout(record.retryTimer)
    if (record.children !== undefined) {
      for (const childKey of [...record.children.keys()]) releaseRecord(childKey)
      record.children.clear()
    }
    record.closed = true
    try { record.handle?.close() } catch {}
  }

  function onPlainDir(record, eventType, filename) {
    const name = normalizePath(filename ?? '')
    if (name === '' || eventType !== 'rename') return
    notifyOwners(
      (owner) => owner.dirs.has(record.key),
      (owner) => {
        owner.changedDirs.add(record.path)
        if (eventType === 'rename') owner.invalidationPaths.add(record.path)
      },
    )
  }

  function onFile(record, eventType, filename) {
    if (!samePath(filename ?? '', basename(record.path))) return
    notifyOwners(
      (owner) => owner.files.has(record.key),
      (owner) => {
        owner.changedFiles.add(record.path)
        owner.invalidationPaths.add(record.path)
      },
    )
  }

  function onSkillRoot(record) {
    discoverSkillChildren(record)
    notifyOwners(
      (owner) => owner.skillRoots.has(record.key),
      (owner) => owner.changedSkills.add(record.key),
    )
  }

  function onSkillChild(record, eventType, filename) {
    if (!isSkillEntry(filename ?? '')) return
    notifyOwners(
      (owner) => {
        for (const root of owner.skillRoots) {
          if (record.key.startsWith(`${root}/`)) return true
        }
        return false
      },
      (owner) => {
        for (const root of owner.skillRoots) {
          if (record.key.startsWith(`${root}/`)) owner.changedSkills.add(root)
        }
      },
    )
  }

  function discoverSkillChildren(record) {
    let entries
    try {
      entries = readdirSync(record.path, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const child = join(record.path, entry.name)
      const key = normalizePath(child)
      if (record.children.has(key)) continue
      record.children.set(key, attachRecord(key, child, 'skill-child', onSkillChild))
    }
  }

  function dirnameOf(target) {
    const text = String(target).replace(/\\/g, '/')
    const index = text.lastIndexOf('/')
    if (index <= 0) return '.'
    return text.slice(0, index)
  }

  function attachDir(owner, target) {
    const key = normalizePath(target)
    if (!owner.dirs.has(key)) {
      owner.dirs.add(key)
      attachRecord(key, target, 'dir', onPlainDir)
    }
  }

  function attachFile(owner, target) {
    const key = normalizePath(target)
    if (!owner.files.has(key)) {
      owner.files.add(key)
      attachRecord(key, target, 'file', onFile)
    }
  }

  function attachSkillRoot(owner, root) {
    const key = normalizePath(root)
    const record = attachRecord(key, root, 'skill-root', onSkillRoot)
    owner.skillRoots.add(key)
    discoverSkillChildren(record)
  }

  function applySync(owner, state) {
    const nextDirs = new Set(state.dirs.map(normalizePath))
    const nextFiles = new Set(state.files.map(normalizePath))
    const nextSkills = new Set(state.skillDirs.map(normalizePath))
    for (const key of [...owner.dirs]) if (!nextDirs.has(key)) { owner.dirs.delete(key); releaseRecord(key) }
    for (const key of [...owner.files]) if (!nextFiles.has(key)) { owner.files.delete(key); releaseRecord(key) }
    for (const key of [...owner.skillRoots]) if (!nextSkills.has(key)) { owner.skillRoots.delete(key); releaseRecord(key) }
    for (const entry of state.dirs) attachDir(owner, entry)
    for (const entry of state.files) attachFile(owner, entry)
    for (const entry of state.skillDirs) attachSkillRoot(owner, entry)
    return { ok: true, dirs: state.dirs.length, files: state.files.length }
  }

  function openStream(ownerId, signal) {
    assertOwner(ownerId)
    if (owners.has(ownerId)) {
      return new Response(JSON.stringify({ error: 'owner stream already open' }), {
        status: 409,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      })
    }
    if (owners.size >= maxOwners) {
      return new Response(JSON.stringify({ error: 'too many live owners' }), {
        status: 503,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      })
    }
    const owner = {
      id: ownerId,
      open: true,
      dirs: new Set(),
      files: new Set(),
      skillRoots: new Set(),
      changedDirs: new Set(),
      changedFiles: new Set(),
      changedSkills: new Set(),
      invalidationPaths: new Set(),
      ring: new SseRing(256),
      controller: undefined,
      flushTimer: null,
      maxWaitTimer: null,
      firstEventAt: null,
      lastInvalidation: null,
    }
    owners.set(ownerId, owner)
    owner.ring.push(encoder.encode(READY_FRAME))
    const stream = new ReadableStream({
      start(controller) {
        owner.controller = controller
        void pump(owner)
      },
      cancel() {
        removeOwner(ownerId)
      },
    })
    if (typeof signal?.addEventListener === 'function') {
      signal.addEventListener('abort', () => removeOwner(ownerId), { once: true })
    }
    const invalidation = setInterval(() => drainInvalidations(owner), Math.max(1, refInvalidationMs))
    invalidation.unref?.()
    owner.invalidationTimer = invalidation
    return new Response(stream, {
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store',
        connection: 'keep-alive',
      },
    })
  }

  async function pump(owner) {
    for (;;) {
      if (!owner.open) return
      const { value, done } = await owner.ring.next()
      if (done || owner.controller === undefined) return
      try {
        owner.controller.enqueue(value)
      } catch {
        return
      }
    }
  }

  function drainInvalidations(owner) {
    if (owner.invalidationPaths.size === 0) return
    const paths = [...owner.invalidationPaths]
    owner.invalidationPaths.clear()
    invalidateFileReferences(ctx, paths)
  }

  function removeOwner(ownerId) {
    const owner = owners.get(ownerId)
    if (owner === undefined) return
    owners.delete(ownerId)
    owner.open = false
    if (owner.flushTimer !== null) clearTimeout(owner.flushTimer)
    if (owner.maxWaitTimer !== null) clearTimeout(owner.maxWaitTimer)
    if (owner.invalidationTimer !== undefined) clearInterval(owner.invalidationTimer)
    for (const key of owner.dirs) releaseRecord(key)
    for (const key of owner.files) releaseRecord(key)
    for (const key of owner.skillRoots) releaseRecord(key)
    drainInvalidations(owner)
    owner.ring.close()
    try { owner.controller?.close() } catch {}
  }

  function sync(state) {
    if (state === null || typeof state !== 'object' || Array.isArray(state)) {
      throw new HttpError(400, 'sync body must be an object')
    }
    assertOwner(state.owner)
    assertPaths(state.dirs ?? [], MAX_DIRS, 'dirs')
    assertPaths(state.files ?? [], MAX_FILES, 'files')
    assertPaths(state.skillDirs ?? [], MAX_SKILL_DIRS, 'skillDirs')
    const owner = owners.get(state.owner)
    if (owner === undefined || !owner.open) throw new HttpError(409, 'owner stream is not open')
    return applySync(owner, {
      dirs: state.dirs ?? [],
      files: state.files ?? [],
      skillDirs: state.skillDirs ?? [],
    })
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const ownerId of [...owners.keys()]) removeOwner(ownerId)
    for (const record of handles.values()) {
      if (record.retryTimer !== null) clearTimeout(record.retryTimer)
      try { record.handle?.close() } catch {}
    }
    handles.clear()
  }

  return { stats, openStream, sync, dispose }
}

/**
 * Register the two live-FS routes and start the shared watch hub for this
 * plugin context. Returns the disposer; the caller wires it into an effect.
 */
export function attachLiveFs(ctx) {
  const hub = createLiveFsHub(ctx)
  const disposers = []
  const syncRoute = ctx?.connection?.fetch?.register?.({
    path: FS_SYNC_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      if (!isSameOriginPost(request, LIVE_HEADER)) return json(403, { error: 'live-fs header required' })
      let state
      try {
        state = await readJsonObject(request)
      } catch (error) {
        return json(error?.status ?? 400, { error: error?.message ?? 'invalid JSON body' })
      }
      try {
        return json(200, hub.sync(state))
      } catch (error) {
        return json(error?.status ?? 500, { error: error?.message ?? 'live-fs sync failed' })
      }
    },
  })
  const watchRoute = ctx?.connection?.fetch?.register?.({
    path: FS_WATCH_PATH,
    methods: ['GET'],
    fetch: (request) => {
      const owner = new URL(request.url).searchParams.get('owner')
      if (typeof owner !== 'string' || owner === '') return json(400, { error: 'missing owner' })
      try {
        return hub.openStream(owner, request.signal)
      } catch (error) {
        return json(error?.status ?? 400, { error: error?.message ?? 'invalid live-fs owner' })
      }
    },
  })
  if (typeof syncRoute === 'function') disposers.push(syncRoute)
  if (typeof watchRoute === 'function') disposers.push(watchRoute)
  return () => {
    for (const dispose of disposers) {
      try { dispose() } catch {}
    }
    hub.dispose()
  }
}
