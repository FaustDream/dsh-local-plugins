/**
 * dsh-browser-hub — host half.
 *
 * Durable bookmarks/homepage settings for the main-panel browser view.
 * The native web view itself is owned by the DSH desktop host patch.
 */
import { homedir } from 'node:os'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const name = 'dsh-browser-hub'

const NS = 'browser-hub'
const STATE_VERSION = 1
const DEFAULT_HOMEPAGE = 'https://www.google.com/'
const MAX_BODY_BYTES = 64 * 1024

const dshHome = () => process.env.DSH_HOME || path.join(homedir(), '.dsh')
const rootDir = () => path.join(dshHome(), NS)
const statePath = () => path.join(rootDir(), 'state.json')

const newId = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
export const isSafeUrl = url => typeof url === 'string' && /^https?:\/\//i.test(url)

export function safeUrl(url, fallback = DEFAULT_HOMEPAGE) {
  if (!isSafeUrl(url)) return fallback
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : fallback
  } catch { return fallback }
}

export function defaultState() {
  const now = Date.now()
  return {
    version: STATE_VERSION,
    profiles: [
      { id: 'main', name: '主账号', createdAt: now },
      { id: 'alt', name: '第二账号', createdAt: now },
    ],
    bookmarks: [
      { id: 'bm-zhihu', title: '知乎', url: 'https://www.zhihu.com', profileId: 'main', createdAt: now },
      { id: 'bm-heihei', title: '小黑盒', url: 'https://www.xiaoheihe.cn', profileId: 'main', createdAt: now },
      { id: 'bm-x', title: 'X', url: 'https://x.com', profileId: 'alt', createdAt: now },
    ],
    activeProfileId: 'main',
    homepage: DEFAULT_HOMEPAGE,
  }
}

export function normalizeState(raw) {
  const base = defaultState()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base
  const profiles = Array.isArray(raw.profiles) && raw.profiles.length > 0
    ? raw.profiles
      .filter(p => p && typeof p.id === 'string' && p.id !== '')
      .map(p => ({
        id: p.id,
        name: typeof p.name === 'string' && p.name.trim() !== '' ? p.name : p.id,
        createdAt: Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
      }))
    : base.profiles
  const known = new Set(profiles.map(p => p.id))
  const bookmarks = Array.isArray(raw.bookmarks)
    ? raw.bookmarks
      .map(b => ({ ...b, url: safeUrl(b.url, '') }))
      .filter(b => b && typeof b.id === 'string' && b.id !== '' && b.url !== '')
      .map(b => ({
        id: b.id,
        title: typeof b.title === 'string' && b.title.trim() !== '' ? b.title : b.url,
        url: b.url,
        profileId: known.has(b.profileId) ? b.profileId : profiles[0].id,
        createdAt: Number.isFinite(b.createdAt) ? b.createdAt : Date.now(),
      }))
    : base.bookmarks
  return {
    version: STATE_VERSION,
    profiles,
    bookmarks,
    activeProfileId: known.has(raw.activeProfileId) ? raw.activeProfileId : profiles[0].id,
    homepage: safeUrl(raw.homepage),
  }
}

export class StateStore {
  constructor() {
    this.cache = null
    this.writing = Promise.resolve()
  }

  async load() {
    if (this.cache !== null) return this.cache
    let raw = null
    try {
      raw = JSON.parse(await readFile(statePath(), 'utf8'))
    } catch (error) {
      if (error?.code !== 'ENOENT') console.error('[browser-hub] unreadable state:', error?.message ?? error)
    }
    this.cache = normalizeState(raw)
    return this.cache
  }

  async update(mutator) {
    // The whole read-modify-write lives inside the queue. Concurrent writers
    // therefore observe the previous writer's committed state, never a stale base.
    const run = this.writing.then(async () => {
      const next = normalizeState(mutator(structuredClone(await this.load())))
      await mkdir(rootDir(), { recursive: true })
      const target = statePath()
      const temporary = `${target}.${process.pid}.tmp`
      await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
      await rename(temporary, target)
      this.cache = next
      return next
    })
    this.writing = run.then(() => {}, () => {})
    return run
  }
}

function json(response, status, body) {
  if (response.writableEnded) return
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify(body))
}

async function readBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new Error('request too large')
    chunks.push(chunk)
  }
  if (size === 0) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid body')
  return parsed
}

function stateView(state) {
  return {
    profiles: state.profiles.map(p => ({ id: p.id, name: p.name, running: false })),
    bookmarks: state.bookmarks,
    activeProfileId: state.activeProfileId,
    homepage: state.homepage,
  }
}

async function handle(request, response, store) {
  const route = new URL(request.url ?? '/', 'http://localhost').pathname

  if (request.method === 'GET' && route === '/dsh-browser-hub/state') {
    json(response, 200, { ok: true, state: stateView(await store.load()) })
    return
  }
  if (request.method === 'GET' && route === '/dsh-browser-hub/diagnostic') {
    json(response, 200, {
      ok: true,
      diagnostic: { home: dshHome(), stateFile: statePath(), bookmarks: (await store.load()).bookmarks.length },
    })
    return
  }
  if (request.method !== 'POST') { json(response, 405, { ok: false, error: 'method-not-allowed' }); return }

  let body
  try { body = await readBody(request) } catch (error) {
    json(response, 400, { ok: false, error: String(error?.message ?? error) })
    return
  }
  const action = typeof body.action === 'string' ? body.action : ''
  let state

  try {
    if (action === 'activate') {
      if (typeof body.profileId !== 'string') throw new Error('profileId required')
      state = await store.update(current => (
        current.profiles.some(p => p.id === body.profileId) ? { ...current, activeProfileId: body.profileId } : current
      ))
    } else if (action === 'set-homepage') {
      if (!isSafeUrl(body.url)) throw new Error('http(s) homepage required')
      state = await store.update(current => ({ ...current, homepage: new URL(body.url).href }))
    } else if (action === 'reset-homepage') {
      state = await store.update(current => ({ ...current, homepage: DEFAULT_HOMEPAGE }))
    } else if (action === 'add-profile') {
      const name = typeof body.name === 'string' && body.name.trim() !== '' ? body.name.trim() : `账号 ${Date.now().toString(36).slice(-4)}`
      state = await store.update(current => ({
        ...current,
        profiles: [...current.profiles, { id: newId('profile'), name, createdAt: Date.now() }],
      }))
    } else if (action === 'add-bookmark') {
      if (typeof body.title !== 'string' || body.title.trim() === '' || !isSafeUrl(body.url)) {
        throw new Error('title and http(s) url are required')
      }
      state = await store.update(current => ({
        ...current,
        bookmarks: [...current.bookmarks, {
          id: newId('bm'), title: body.title.trim().slice(0, 200), url: new URL(body.url).href,
          profileId: current.profiles.some(p => p.id === body.profileId) ? body.profileId : current.activeProfileId,
          createdAt: Date.now(),
        }],
      }))
    } else if (action === 'remove-bookmark') {
      state = await store.update(current => ({ ...current, bookmarks: current.bookmarks.filter(b => b.id !== body.id) }))
    } else {
      throw new Error(`unknown action: ${action}`)
    }
    json(response, 200, { ok: true, state: stateView(state) })
  } catch (error) {
    json(response, 400, { ok: false, error: String(error?.message ?? error) })
  }
}

export function apply(ctx) {
  const store = new StateStore()
  if (typeof ctx.inject === 'function') {
    try {
      ctx.inject(['webServer'], host => {
        const webServer = host?.webServer
        if (typeof webServer?.register !== 'function') return
        for (const route of ['state', 'action', 'diagnostic']) {
          host.effect(() => webServer.register({
            kind: 'exact',
            path: `/dsh-browser-hub/${route}`,
            auth: 'required',
            handler: (request, response) => handle(request, response, store),
          }, `browser-hub: ${route}`))
        }
      })
    } catch (error) {
      console.error('[browser-hub] webServer unavailable:', error?.message ?? error)
    }
  }
  ctx.provide('browserHub')
  ctx.set('browserHub', { state: () => store.load().then(stateView) })
}
