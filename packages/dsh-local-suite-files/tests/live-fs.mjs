/**
 * Behavioral tests for live-fs.js: real non-recursive OS watches, coalescing,
 * multi-owner refcounting, disconnect cleanup, ring-buffer memory bounds and
 * @file reference index invalidation. Uses real temp folders, no DSH required.
 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { attachLiveFs, createLiveFsHub, FS_SYNC_PATH, FS_WATCH_PATH, invalidateFileReferences, SseRing } from '../live-fs.js'

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

function parseFrames(text) {
  const out = []
  for (const block of text.split('\n\n')) {
    if (!block.trim() || block.startsWith(':')) continue
    const lines = block.split('\n')
    let event = 'message'
    const data = []
    for (const line of lines) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      if (line.startsWith('data:')) data.push(line.slice(5).trim())
    }
    out.push({ event, data: data.length ? JSON.parse(data.join('\n')) : null })
  }
  return out
}

function makeReader(response, label) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const seen = []
  let pumping = true
  const pump = (async () => {
    try {
      while (pumping) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const splitAt = buffer.lastIndexOf('\n\n')
        if (splitAt === -1) continue
        const complete = buffer.slice(0, splitAt + 2)
        buffer = buffer.slice(splitAt + 2)
        for (const frame of parseFrames(complete)) seen.push(frame)
      }
    } catch {}
  })()
  return {
    seen,
    async waitFor(pred, timeoutMs = 3000) {
      const deadline = Date.now() + timeoutMs
      while (Date.now() < deadline) {
        const hit = seen.find(pred)
        if (hit) return hit
        await sleep(20)
      }
      throw new Error(`timeout waiting for frame (${label}); saw ${JSON.stringify(seen.slice(-5))}`)
    },
    clear() { seen.length = 0 },
    async close(signalCtl) {
      pumping = false
      try { await reader.cancel() } catch {}
      signalCtl?.abort()
      await Promise.race([pump, sleep(300)])
    },
  }
}

const results = []
function check(name) { results.push(`PASS ${name}`) }

// 1. SseRing fixed capacity and backpressure resync.
{
  const ring = new SseRing(4)
  const bytes = new TextEncoder().encode('x')
  for (let i = 0; i < 500; i += 1) ring.push(bytes)
  assert.equal(ring.size, 4, 'ring size never exceeds capacity')
  assert.equal(ring.slots.length, 4, 'backing array length fixed')
  assert.equal(ring.overflow, true)
  assert.deepEqual(await ring.next(), { value: bytes, done: false })
  assert.deepEqual(await ring.next(), { value: bytes, done: false })
  assert.deepEqual(await ring.next(), { value: bytes, done: false })
  assert.deepEqual(await ring.next(), { value: bytes, done: false })
  const resync = await ring.next()
  assert.equal(new TextDecoder().decode(resync.value), 'event: resync\ndata: {}\n\n')
  ring.close()
  assert.equal((await ring.next()).done, true)
  check('SseRing keeps fixed 4-slot storage and emits resync after overflow')
}

// 2. Validation and stream-bound ownership.
{
  const hub = createLiveFsHub({}, {})
  assert.throws(() => hub.sync({ owner: 'bad owner id', dirs: [] }), (err) => err.status === 400)
  assert.throws(() => hub.sync({ owner: 'ownerA', dirs: [] }), (err) => err.status === 409)
  const ctl = new AbortController()
  const res = hub.openStream('ownerA', ctl.signal)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /text\/event-stream/)
  assert.throws(() => hub.sync({ owner: 'ownerA', dirs: ['relative/folder'] }), (err) => err.status === 400)
  assert.throws(() => hub.sync({ owner: 'ownerA', dirs: Array.from({ length: 40 }, (_, i) => path.resolve(tmpdir(), 'x' + i)) }), (err) => err.status === 400)
  await res.body.cancel()
  ctl.abort()
  await sleep(20)
  assert.equal(hub.stats().owners, 0)
  await hub.dispose()
  check('hub validates owner, absolute paths and per-owner caps; requires live SSE')
}

// 3. Real non-recursive directory watch + atomic-save file watch + shared refs + disconnect cleanup.
{
  const root = await mkdtemp(path.join(tmpdir(), 'dsh-live-fs-'))
  const dirA = path.join(root, 'alpha')
  const dirB = path.join(root, 'beta')
  await mkdir(dirA)
  await mkdir(dirB)
  const fileC = path.join(dirA, 'note.txt')
  await writeFile(fileC, 'initial')

  let invalidated = 0
  const fakeCtx = {
    get(name) {
      if (name !== 'fileReferences') return undefined
      return {
        searches: new Map([
          ['agent1', { search: { invalidate() { invalidated += 1 } } }],
          ['agent2', { search: { invalidate() { invalidated += 1 } } }],
        ]),
      }
    },
  }
  const hub = createLiveFsHub(fakeCtx, { debounceMs: 40, maxWaitMs: 150, retryMs: 500, refInvalidateMs: 60 })
  try {
    const ctl1 = new AbortController()
    const res1 = hub.openStream('ownerOne', ctl1.signal)
    const r1 = makeReader(res1, 'owner1')
    await r1.waitFor(f => f.event === 'ready')
    const owner1Sync = hub.sync({ owner: 'ownerOne', dirs: [dirA], files: [fileC] })
    assert.deepEqual(owner1Sync, { ok: true, dirs: 1, files: 1 })
    await sleep(120) // let OS watch attach

    // External create in watched directory.
    await mkdir(path.join(dirA, 'external-folder'))
    await r1.waitFor(f => f.event === 'change' && (f.data.dirs || []).some(p => path.resolve(p) === path.resolve(dirA)))
    await sleep(300)
    r1.clear()
    invalidated = 0

    // Change inside a subdirectory must NOT trigger the non-recursive parent watch.
    await writeFile(path.join(dirA, 'external-folder', 'deep.txt'), 'deep')
    await sleep(250)
    assert.equal(r1.seen.some(f => f.event === 'change'), false, 'subdir changes do not trigger parent-only watch')
    check('non-recursive OS dir watch detects external mkdir and ignores subdirectories')

    // External file content modification -> coalesced change frame.
    await writeFile(fileC, 'external edit one')
    await r1.waitFor(f => f.event === 'change' && (f.data.files || []).some(p => path.resolve(p) === path.resolve(fileC)))
    await sleep(300)
    r1.clear()
    check('file watch via parent handle detects external content edit')

    // Atomic save (write temp then rename over target) and delete+recreate.
    const tmp = path.join(dirA, 'note.txt.tmp-save')
    await writeFile(tmp, 'atomic v2')
    await rename(tmp, fileC)
    await r1.waitFor(f => f.event === 'change' && (f.data.files || []).some(p => path.resolve(p) === path.resolve(fileC)))
    await sleep(300)
    r1.clear()
    await rm(fileC)
    await r1.waitFor(f => f.event === 'change')
    await sleep(200)
    await writeFile(fileC, 'recreated externally')
    await r1.waitFor(f => f.event === 'change' && (f.data.files || []).some(p => path.resolve(p) === path.resolve(fileC)), 3000)
    check('file watch survives atomic rename-over and delete+recreate')

    // @file index invalidation fires on renames (bounded, no scan).
    await sleep(150)
    assert.ok(invalidated > 0, `expected @file invalidation on renames, got ${invalidated}`)
    check('directory renames invalidate cached @file search indexes without scanning')

    // Multi-owner sharing and independent refcount release.
    const ctl2 = new AbortController()
    const res2 = hub.openStream('ownerTwo', ctl2.signal)
    const r2 = makeReader(res2, 'owner2')
    await r2.waitFor(f => f.event === 'ready')
    hub.sync({ owner: 'ownerTwo', dirs: [dirA], files: [] })
    assert.equal(hub.stats().owners, 2)
    assert.equal(hub.stats().subs, 2, 'dirA shared between ownerOne and ownerTwo -> one sub')
    hub.sync({ owner: 'ownerTwo', dirs: [], files: [] })
    assert.equal(hub.stats().subs, 2, 'releasing ownerTwo keeps ownerOne watches')

    // ownerOne removes fileC watch while keeping dirA.
    hub.sync({ owner: 'ownerOne', dirs: [dirA], files: [] })
    assert.equal(hub.stats().subs, 1, 'dropped fileC watch closes immediately while dirA stays')
    // Disconnect ownerOne -> its last watch released and owner count drops.
    await r1.close(ctl1)
    const deadline = Date.now() + 1500
    while (Date.now() < deadline && (hub.stats().owners > 1 || hub.stats().subs > 0)) await sleep(25)
    assert.equal(hub.stats().owners, 1, 'ownerOne removed on disconnect')
    assert.equal(hub.stats().subs, 0, 'ownerOne watches closed on disconnect')
    await r2.close(ctl2)
    check('multi-owner watch sharing and disconnect cleanup release every OS handle')
  } finally {
    await hub.dispose()
    await rm(root, { recursive: true, force: true })
  }
  assert.equal(hub.stats().subs, 0)
}

// 4. Excess owners rejected without opening extra streams.
{
  const hub = createLiveFsHub({}, { maxOwners: 1 })
  const ctl1 = new AbortController()
  const r1 = hub.openStream('one', ctl1.signal)
  const r2 = hub.openStream('two', new AbortController().signal)
  assert.equal(r1.status, 200)
  assert.equal(r2.status, 503)
  r1.body.cancel()
  ctl1.abort()
  await hub.dispose()
  check('maxOwners cap rejects extra SSE streams with 503')
}

// 5. Skill root watching catches bundle SKILL.md edits and new bundle folders, then releases all handles.
{
  const root = await mkdtemp(path.join(tmpdir(), 'dsh-live-skills-'))
  const skillDir = path.join(root, 'alpha')
  await mkdir(skillDir, { recursive: true })
  await writeFile(path.join(skillDir, 'SKILL.md'), '---\nname: alpha\n---\nv1')
  const hub = createLiveFsHub({}, { debounceMs: 60, maxWaitMs: 200 })
  const ctl = new AbortController()
  try {
    const res = hub.openStream('skillsOwner', ctl.signal)
    const reader = makeReader(res, 'skills')
    await reader.waitFor(f => f.event === 'ready')
    hub.sync({ owner: 'skillsOwner', dirs: [], files: [], skillDirs: [root] })
    await sleep(400) // allow direct child bundle directory watch attach
    const handlesWhileActive = hub.stats().activeWorkers
    assert.ok(handlesWhileActive >= 2, `expected root + bundle child watchers, got ${handlesWhileActive}`)
    await writeFile(path.join(skillDir, 'SKILL.md'), '---\nname: alpha\n---\nv2')
    await reader.waitFor(f => f.event === 'change' && f.data.skills === true)
    check('skill root watch reports SKILL.md edits inside bundle subdirectories')

    reader.clear()
    const newBundle = path.join(root, 'beta')
    await mkdir(newBundle)
    await writeFile(path.join(newBundle, 'SKILL.md'), '---\nname: beta\n---\n')
    await reader.waitFor(f => f.event === 'change' && f.data.skills === true)
    check('skill root watch reports externally created skill bundles')

    await reader.close(ctl)
    const deadline = Date.now() + 1500
    while (Date.now() < deadline && hub.stats().subs > 0) await sleep(25)
    assert.equal(hub.stats().subs, 0, 'all skill watchers (including child refs) released on SSE close')
    check('skill child watch refs fully released when SSE stream closes')
  } finally {
    await hub.dispose()
    await rm(root, { recursive: true, force: true })
  }
}

// 6. Route-level integration: CSRF header gate, multi-owner frame isolation, real SSE over fetch handlers.
{
  const rootA = await mkdtemp(path.join(tmpdir(), 'dsh-live-route-a-'))
  const rootB = await mkdtemp(path.join(tmpdir(), 'dsh-live-route-b-'))
  const routes = new Map()
  const ctx = {
    connection: {
      fetch: {
        register: (spec) => {
          routes.set(spec.path, spec)
          return () => routes.delete(spec.path)
        },
      },
    },
  }
  const cleanup = attachLiveFs(ctx)
  try {
    assert.ok(routes.has(FS_WATCH_PATH) && routes.has(FS_SYNC_PATH), 'both live routes registered')
    const forbidden = await routes.get(FS_SYNC_PATH).fetch(new Request('http://localhost' + FS_SYNC_PATH, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: 'routeA' }),
    }))
    assert.equal(forbidden.status, 403, 'sync POST without custom header rejected with 403')
    const notOpen = await routes.get(FS_SYNC_PATH).fetch(new Request('http://localhost' + FS_SYNC_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-local-suite-live': '1' },
      body: JSON.stringify({ owner: 'routeA', dirs: [rootA] }),
    }))
    assert.equal(notOpen.status, 409, 'sync POST for unopened owner returns 409')

    const ctlA = new AbortController()
    const ctlB = new AbortController()
    const resA = await routes.get(FS_WATCH_PATH).fetch(new Request('http://localhost' + FS_WATCH_PATH + '?owner=routeA', { signal: ctlA.signal }))
    const resB = await routes.get(FS_WATCH_PATH).fetch(new Request('http://localhost' + FS_WATCH_PATH + '?owner=routeB', { signal: ctlB.signal }))
    assert.ok(String(resA.headers.get('content-type')).startsWith('text/event-stream'))
    const rA = makeReader(resA, 'routeA')
    const rB = makeReader(resB, 'routeB')
    await rA.waitFor(f => f.event === 'ready')
    await rB.waitFor(f => f.event === 'ready')
    const hdrs = { 'content-type': 'application/json', 'x-local-suite-live': '1' }
    const syncA = await routes.get(FS_SYNC_PATH).fetch(new Request('http://localhost' + FS_SYNC_PATH, {
      method: 'POST', headers: hdrs, body: JSON.stringify({ owner: 'routeA', dirs: [rootA] }),
    }))
    assert.equal(syncA.status, 200)
    await routes.get(FS_SYNC_PATH).fetch(new Request('http://localhost' + FS_SYNC_PATH, {
      method: 'POST', headers: hdrs, body: JSON.stringify({ owner: 'routeB', dirs: [rootB] }),
    }))

    rA.clear(); rB.clear()
    await mkdir(path.join(rootA, 'only-in-a'))
    await rA.waitFor(f => f.event === 'change' && (f.data.dirs || []).some(p => path.resolve(p) === path.resolve(rootA)))
    await sleep(300)
    assert.equal(rB.seen.some(f => f.event === 'change' && (f.data.dirs || []).length > 0), false, 'owner B never receives owner A directory paths')

    await rA.close(ctlA)
    await rB.close(ctlB)
    check('route gate, per-owner frame isolation and SSE cleanup work end-to-end')
  } finally {
    await cleanup()
    await rm(rootA, { recursive: true, force: true })
    await rm(rootB, { recursive: true, force: true })
  }
}

console.log(results.join('\n'))
